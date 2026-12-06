from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from fpdf import FPDF
from fpdf.fonts import FontFace

from app.core.billing_logo import decode_billing_logo

NAVY = (16, 42, 67)
INK = (15, 23, 42)
MUTED = (100, 116, 139)
LINE = (226, 232, 240)
TEAL = (15, 118, 110)
TEAL_BG = (231, 246, 244)
CANVAS = (248, 250, 252)
DECLARATION = "We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct."
TERMS = "Please make payment by the due date mentioned above."
ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def build_pdf(lines: list[str]) -> bytes:
    commands = ["BT", "/F1 11 Tf", "48 800 Td", "14 TL"]
    for index, line in enumerate(lines[:45]):
        safe = line.encode("latin-1", "replace").decode("latin-1")
        safe = safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if index:
            commands.append("T*")
        commands.append(f"({safe}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    output = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(output))
        output.extend(f"{number} 0 obj\n".encode())
        output.extend(obj)
        output.extend(b"\nendobj\n")
    xref = len(output)
    output.extend(f"xref\n0 {len(objects) + 1}\n".encode())
    output.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.extend(f"{offset:010d} 00000 n \n".encode())
    output.extend(
        f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    )
    return bytes(output)


def _text(value) -> str:
    return str(value or "").encode("latin-1", "replace").decode("latin-1")


def _money(value) -> str:
    try:
        number = Decimal(str(value if value not in (None, "") else "0")).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        number = Decimal("0.00")
    sign = "-" if number < 0 else ""
    whole, fraction = f"{abs(number):.2f}".split(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while head:
            groups.append(head[-2:])
            head = head[:-2]
        whole = ",".join(reversed(groups)) + "," + tail
    return f"{sign}{whole}.{fraction}"


def _below_thousand(value: int) -> str:
    hundred, rest = divmod(value, 100)
    parts = []
    if hundred:
        parts.append(f"{ONES[hundred]} hundred")
    if rest:
        parts.append(ONES[rest] if rest < 20 else f"{TENS[rest // 10]} {ONES[rest % 10]}".strip())
    return " ".join(parts)


def _words(value) -> str:
    try:
        number = Decimal(str(value or "0")).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        number = Decimal("0.00")
    rupees, coins = divmod(int(abs(number) * 100), 100)
    if rupees == 0 and coins == 0:
        return "Rupees Zero Only."
    remaining = rupees
    parts = []
    for scale, name in ((10000000, "crore"), (100000, "lakh"), (1000, "thousand")):
        count, remaining = divmod(remaining, scale)
        if count:
            parts.append(f"{_below_thousand(count)} {name}")
    if remaining:
        parts.append(_below_thousand(remaining))
    titled = " ".join(parts).strip() or "zero"
    titled = " ".join(word if word == "and" else word.capitalize() for word in titled.split())
    coins_text = f" and {_below_thousand(coins).title()} Paise" if coins else ""
    return f"Rupees {titled}{coins_text} Only."


def _rate(value) -> str:
    try:
        number = Decimal(str(value or 0)).normalize()
    except (InvalidOperation, ValueError):
        return "0"
    text = format(number, "f")
    return text.rstrip("0").rstrip(".") if "." in text else text


def _when(value) -> str:
    if isinstance(value, datetime):
        value = value.date()
    if isinstance(value, date):
        return value.strftime("%d-%b-%Y")
    text = str(value or "")[:10]
    try:
        return datetime.strptime(text, "%Y-%m-%d").strftime("%d-%b-%Y")
    except ValueError:
        return text or "—"


def _party(party: dict | None, fallback: str) -> list[str]:
    party = party or {}
    place = ", ".join(part for part in (party.get("city"), party.get("district"), party.get("state")) if part)
    locality = " - ".join(part for part in (place, party.get("postal_code")) if part)
    lines = [
        party.get("name") or fallback,
        party.get("line1"),
        party.get("line2"),
        locality,
        f"GSTIN: {party['gstin']}" if party.get("gstin") else "",
        f"Phone: {party['phone']}" if party.get("phone") else "",
        f"Email: {party['email']}" if party.get("email") else "",
    ]
    return [_text(line) for line in lines if line and str(line).strip()]


def _invoice_recipients(snapshot: dict) -> tuple[dict, dict | None]:
    fields = ("name", "line1", "line2", "city", "district", "state", "postal_code", "gstin", "phone", "email")
    buyer = snapshot.get("bill_to") or {}
    ship = snapshot.get("to") or {}

    def normalized(party: dict, key: str) -> str:
        return " ".join(str(party.get(key) or "").split()).casefold()

    if not any(normalized(buyer, key) for key in fields):
        return ship, None
    if not any(normalized(ship, key) for key in fields):
        return buyer, None
    different = any(normalized(buyer, key) != normalized(ship, key) for key in fields)
    different_country = (normalized(buyer, "country") or "in") != (normalized(ship, "country") or "in")
    return buyer, ship if different or different_country else None


STITCH_LAYOUTS = {
    "classic_executive": ((24, 52, 76), (242, 246, 248), 9, 5),
    "modern_minimalist": ((23, 35, 39), (255, 255, 255), 9, 6),
    "teal_banner": ((17, 92, 100), (235, 244, 245), 9, 5),
    "teal_banner_bulk": ((17, 92, 100), (235, 244, 245), 7, 3.3),
    "compact_ledger": ((45, 56, 59), (236, 240, 240), 8, 3.8),
    "two_column_sidebar": ((32, 55, 67), (235, 243, 244), 8, 4.6),
    "warm_editorial": ((104, 80, 56), (245, 238, 228), 9, 5),
}


def _build_stitch_invoice_pdf(invoice, customer, items, snapshot, *, logo, layout, subtitle) -> bytes:
    accent, wash, font_size, row_height = STITCH_LAYOUTS[layout]
    sidebar = layout == "two_column_sidebar"
    bulk = layout == "teal_banner_bulk"
    banner = bulk or layout == "teal_banner"
    seller = snapshot.get("from") or {}
    buyer, ship = _invoice_recipients(snapshot)
    company = _text(seller.get("name") or snapshot.get("merchant_name") or "Business").upper()
    margin = 8 if bulk else 11
    pdf = FPDF(format="A4")
    pdf.set_margins(66 if sidebar else margin, margin, margin)
    pdf.set_auto_page_break(True, margin=margin)
    pdf.add_page()
    pdf.set_draw_color(204, 217, 219)
    pdf.set_fill_color(*accent)
    if sidebar:
        pdf.rect(0, 0, 60, pdf.h, "F")
    elif banner:
        pdf.rect(0, 0, pdf.w, 35, "F")
    elif layout == "warm_editorial":
        pdf.rect(margin, margin, pdf.epw, 1, "F")
    family = "Times" if layout == "warm_editorial" else "Helvetica"
    brand_x = margin
    brand_y = margin + (3 if layout == "warm_editorial" else 0)
    logo_image = decode_billing_logo(logo)
    if logo_image is not None:
        pdf.image(logo_image, x=brand_x, y=brand_y, w=17, h=10, keep_aspect_ratio=True)
        if sidebar:
            brand_y += 13
        else:
            brand_x += 20
    pdf.set_xy(brand_x, brand_y)
    pdf.set_text_color(*(255, 255, 255) if banner or sidebar else INK)
    pdf.set_font(family, "B", 12 if bulk or sidebar else 16)
    seller_lines = _party(seller, company)
    pdf.multi_cell(45 if sidebar else 100, 5, company, align="L", new_x="LEFT", new_y="NEXT")
    if subtitle:
        pdf.set_font(family, "", font_size)
        pdf.multi_cell(45 if sidebar else 100, 4, _text(subtitle), align="L", new_x="LMARGIN", new_y="NEXT")
    header_bottom = pdf.get_y()
    terms = _text(snapshot.get("payment_terms"))
    if terms.isdecimal():
        terms += " days"
    metadata = [f"Invoice #: {_text(invoice.invoice_no)}", f"Date: {_text(_when(invoice.invoice_date))}"]
    if invoice.due_date:
        metadata.append(f"Due: {_text(_when(invoice.due_date))}")
    if snapshot.get("reference_no"):
        metadata.append(f"PO #: {_text(snapshot['reference_no'])}")
    if terms:
        metadata.append(f"Terms: {terms}")
    pdf.set_font("Helvetica", "", font_size)
    if sidebar:
        pdf.set_xy(margin, header_bottom + 7)
        pdf.multi_cell(45, 4, "\n".join(seller_lines[1:]), new_x="LEFT", new_y="NEXT")
        pdf.ln(5)
        pdf.set_x(margin)
    else:
        pdf.set_xy(125, brand_y)
    pdf.set_font(family, "B", 13 if bulk else 17)
    pdf.cell(45 if sidebar else 74, 6, "TAX INVOICE", align="L" if sidebar else "R", new_x="LEFT", new_y="NEXT")
    pdf.set_font("Helvetica", "", font_size)
    pdf.multi_cell(45 if sidebar else 74, 3.5, "\n".join(metadata), align="L" if sidebar else "R", new_x="LMARGIN", new_y="NEXT")
    pdf.set_y(margin if sidebar else max(header_bottom, pdf.get_y(), 35 if banner else 0) + 5)
    pdf.set_text_color(*INK)
    pdf.set_fill_color(255, 255, 255)
    fill = FontFace(fill_color=wash)
    supply = _text(f"Place of supply: {snapshot.get('place_of_supply') or buyer.get('state') or '-'}")
    buyer_lines = _party(buyer, customer.display_name if customer else "Buyer")
    party_details = [("BILL TO", buyer_lines), ("SHIP TO", _party(ship, buyer.get("name") or "Ship to") + [supply])] if ship else [("TO", buyer_lines + [supply])]
    if not sidebar:
        party_details.insert(0, ("FROM", seller_lines))
    with pdf.table(align="LEFT", first_row_as_headings=False, text_align="LEFT", line_height=3.8, padding=1,
                   borders_layout="NONE") as table:
        parties = table.row()
        for label, details in party_details:
            parties.cell("\n".join([label, *details]), style=fill, v_align="TOP")
    pdf.ln(4)

    show_discount = snapshot.get("show_discount") is not False
    headers = ["#", "Description", "HSN/SAC", "Qty", "Rate", "Taxable"]
    widths = [6, 42, 12, 8, 14, 18]
    if bulk:
        headers = ["#", "Description", "HSN", "Unit", "Qty", "Rate", "Taxable", "Tax", "CGST", "SGST", "IGST"]
        widths = [4, 23, 9, 6, 6, 9, 11, 8, 8, 8, 8]
    elif sidebar:
        headers, widths = ["#", "Item", "Qty", "Rate", "Taxable"], [7, 41, 10, 19, 23]
    elif show_discount:
        headers.insert(-1, "Discount")
        widths = [6, 34, 11, 8, 13, 12, 16]
    heading = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=accent) if layout == "classic_executive" else FontFace(emphasis="BOLD", fill_color=wash)
    lines = snapshot.get("lines") or [
        {"description": item.description, "quantity": item.quantity, "unit_price": item.unit_price,
         "discount": item.discount_amount, "taxable": item.line_total - item.tax_amount, "igst": item.tax_amount}
        for item in items
    ]
    taxes: dict[str, Decimal] = {}
    with pdf.table(align="LEFT", col_widths=widths, headings_style=heading,
                   text_align=("RIGHT", "LEFT", *("RIGHT" for _ in headers[2:])),
                   borders_layout="ALL" if layout == "compact_ledger" else "HORIZONTAL_LINES",
                   line_height=row_height, padding=0.5 if bulk else 0.9) as table:
        table.row(headers)
        for index, line in enumerate(lines, 1):
            rate = Decimal(_rate(line.get("gst_rate")))
            parts = [Decimal(str(line.get(key) or 0)) for key in ("cgst", "sgst", "igst")]
            for name, percent, amount in zip(("CGST", "SGST", "IGST"), (rate / 2, rate / 2, rate), parts):
                if amount:
                    label = f"{name} @ {_rate(percent)}%" if rate else "GST"
                    taxes[label] = taxes.get(label, Decimal(0)) + amount
            prefix = [str(index), _text(line.get("description") or "Item")]
            amounts = [_rate(line.get("quantity")), _money(line.get("unit_price"))]
            taxable = _money(line.get("taxable"))
            if bulk:
                cells = [*prefix, _text(line.get("hsn")), _text(line.get("unit")), *amounts, taxable, _money(sum(parts)), *map(_money, parts)]
            elif sidebar:
                cells = [*prefix, *amounts, taxable]
            else:
                discount = [_money(line.get("discount"))] if show_discount else []
                cells = [*prefix, _text(line.get("hsn")), *amounts, *discount, taxable]
            table.row(cells)

    taxable = invoice.grand_total - invoice.shipping_amount - invoice.tax_total
    totals = [("Taxable value", taxable), *taxes.items(), ("Total GST", invoice.tax_total)]
    if invoice.shipping_amount:
        totals.append(("Additional charges", invoice.shipping_amount))
    totals.append(("Grand total", invoice.grand_total))
    if pdf.will_page_break((len(totals) + 4) * 6):
        pdf.add_page()
    pdf.ln(4)
    with pdf.table(align="LEFT", col_widths=(52, 27, 21), first_row_as_headings=False, text_align=("LEFT", "LEFT", "RIGHT"),
                   borders_layout="HORIZONTAL_LINES", line_height=4, padding=1) as table:
        for index, (label, amount) in enumerate(totals):
            row = table.row()
            if index == 0:
                row.cell("AMOUNT IN WORDS\n" + _words(invoice.grand_total), rowspan=len(totals), v_align="TOP")
            style = heading if label == "Grand total" else None
            row.cell(label, style=style)
            row.cell(f"Rs. {_money(amount)}", style=style)
    if invoice.notes:
        pdf.ln(3)
        pdf.multi_cell(0, 4, _text(invoice.notes), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(5)
    pdf.cell(pdf.epw / 2, 5, "Signature of buyer")
    pdf.multi_cell(pdf.epw / 2, 5, f"For {company}", align="R")
    return bytes(pdf.output())


def _build_tabular_invoice_pdf(invoice, customer, items, snapshot, *, logo, subtitle, layout) -> bytes:
    seller = snapshot.get("from") or {}
    buyer, ship = _invoice_recipients(snapshot)
    business = _text(seller.get("name") or snapshot.get("merchant_name") or "Business").upper()
    letterhead = layout == "letterhead"
    compact = layout == "compact"
    margin = 8 if compact else 11
    row_height = 3.5 if compact else 4.5
    pdf = FPDF(format="A4", unit="mm")
    pdf.set_margins(margin, margin + 1, margin)
    pdf.set_auto_page_break(True, margin=margin)
    pdf.add_page()
    pdf.set_draw_color(126, 126, 126)
    panel_color = (234, 245, 243) if letterhead else (218, 218, 218)
    accent = (12, 93, 97) if letterhead else (95, 95, 95)
    heading = FontFace(emphasis="BOLD", fill_color=panel_color)
    table_heading = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=accent) if letterhead else heading

    if letterhead:
        pdf.set_fill_color(*accent)
        pdf.rect(margin, pdf.get_y(), pdf.epw, 2, "F")
        pdf.ln(6)

    logo_image = decode_billing_logo(logo)
    if logo_image is not None:
        pdf.image(logo_image, x=51 if layout == "engineering" else margin, y=pdf.get_y(), w=25, h=10 if compact else 13, keep_aspect_ratio=True)
        pdf.ln(12 if compact else 15)
    top = pdf.get_y()
    seller_alignment = "C" if layout == "engineering" else "L"
    pdf.set_font("Helvetica", "B", 12 if compact else 14)
    pdf.multi_cell(106, 6, business, align=seller_alignment, new_x="LMARGIN", new_y="NEXT")
    if subtitle:
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(106, 5, _text(subtitle), align=seller_alignment, new_x="LMARGIN", new_y="NEXT")
    details_top = max(pdf.get_y(), top + (11 if letterhead else 8)) + (2 if compact else 5)
    pdf.set_xy(118, top)
    pdf.set_font("Helvetica", "B", 14 if compact else 21)
    pdf.set_text_color(*accent)
    pdf.cell(81, 8, "TAX INVOICE", align="C" if layout == "engineering" else "R")
    if letterhead:
        pdf.set_xy(118, top + 8)
        pdf.set_font("Helvetica", "", 9)
        pdf.cell(81, 4, _text(f"{invoice.invoice_no} | {_when(invoice.invoice_date)}"), align="R")
    pdf.set_text_color(24, 24, 24)

    pdf.set_xy(margin, details_top)
    pdf.set_font("Helvetica", "", 8 if compact else 9)
    pdf.multi_cell(106, 4.2, "\n".join(["FROM", *_party(seller, business)[1:]]), new_x="LMARGIN", new_y="NEXT")
    seller_bottom = pdf.get_y()
    terms = _text(snapshot.get("payment_terms"))
    if terms.isdecimal():
        terms += " days"
    pdf.set_xy(118, details_top)
    pdf.set_fill_color(255, 255, 255)
    with pdf.table(width=81, align="RIGHT", text_align="CENTER", first_row_as_headings=False, line_height=4, padding=0.8) as table:
        metadata = [(("PO #", "TERMS"), (_text(snapshot.get("reference_no")) or "-", terms or "-"))]
        if not letterhead:
            metadata.insert(0, (("INVOICE #", "DATE"), (_text(invoice.invoice_no), _text(_when(invoice.invoice_date)))))
        for labels, values in metadata:
            row = table.row()
            for label in labels:
                row.cell(label, style=heading)
            table.row(values)
    pdf.set_y(max(seller_bottom, pdf.get_y()) + 5)
    pdf.set_fill_color(*panel_color)
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(pdf.epw, 6, "BILL TO" if ship else "TO", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")
    buyer_lines = _party(buyer, customer.display_name if customer else "Buyer")
    pdf.multi_cell(0, 4, buyer_lines[0], new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    pdf.multi_cell(0, 4, "\n".join(buyer_lines[1:]), new_x="LMARGIN", new_y="NEXT")
    if ship:
        pdf.set_font("Helvetica", "B", 9)
        pdf.cell(pdf.epw, 6, "SHIP TO", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        pdf.multi_cell(0, 4, "\n".join(_party(ship, buyer_lines[0])), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)
    pdf.set_fill_color(255, 255, 255)

    taxes: dict[str, Decimal] = {}
    saved_lines = snapshot.get("lines") or []
    rows = saved_lines or [
        {"description": item.description, "quantity": item.quantity, "unit_price": item.unit_price,
         "taxable": item.line_total - item.tax_amount, "igst": item.tax_amount}
        for item in items
    ]
    with pdf.table(col_widths=(57, 8, 15, 20), text_align=("LEFT", "RIGHT", "RIGHT", "RIGHT"),
                   headings_style=table_heading, line_height=row_height, padding=0.6 if compact else 1) as table:
        table.row(("DESCRIPTION", "QTY", "UNIT PRICE", "AMOUNT"))
        for item in rows:
            description = _text(item.get("description") or "Item")
            if item.get("hsn") and item["hsn"] != "—":
                description += "\nHSN/SAC " + _text(item["hsn"])
            rate = Decimal(_rate(item.get("gst_rate")))
            for name, percent in (("CGST", rate / 2), ("SGST", rate / 2), ("IGST", rate)):
                amount = Decimal(str(item.get(name.lower()) or 0))
                if amount:
                    label = f"{name} @ {_rate(percent)}%" if rate else "GST"
                    taxes[label] = taxes.get(label, Decimal("0")) + amount
            table.row((description, _rate(item.get("quantity")), _money(item.get("unit_price")), _money(item.get("taxable"))))
        if layout == "engineering" and len(rows) < 8:
            table.row(("", "", "", ""), min_height=max(25, 82 - 6 * len(rows)))

    totals = [("Total amount before tax", invoice.grand_total - invoice.shipping_amount - invoice.tax_total), *taxes.items(), ("Total tax", invoice.tax_total)]
    if invoice.shipping_amount:
        totals.append(("Additional charges", invoice.shipping_amount))
    totals.append(("TOTAL", invoice.grand_total))
    if pdf.will_page_break((len(totals) + 1) * 7 + 17):
        pdf.add_page()
    with pdf.table(col_widths=(57, 23, 20), text_align=("LEFT", "LEFT", "RIGHT"),
                   first_row_as_headings=False, line_height=row_height, padding=0.6 if compact else 1) as table:
        for index, (label, amount) in enumerate(totals):
            row = table.row()
            if index == 0:
                row.cell(_words(invoice.grand_total), rowspan=len(totals))
            style = heading if label == "TOTAL" else None
            row.cell(label, style=style)
            row.cell(f"Rs. {_money(amount)}", style=style)
        signatures = table.row()
        signature_padding = (2, 2, 6 if compact else 12, 2)
        signatures.cell("Signature of buyer", align="CENTER", padding=signature_padding)
        signatures.cell(f"For {business}", colspan=2, align="CENTER", padding=signature_padding)
    return bytes(pdf.output())


def build_invoice_pdf(invoice, customer, items, *, logo=None, template=None) -> bytes:
    snapshot = invoice.billing_snapshot or {}
    layout = template.get("layout") if isinstance(template, dict) else None
    if isinstance(layout, str) and layout in STITCH_LAYOUTS:
        return _build_stitch_invoice_pdf(invoice, customer, items, snapshot, logo=logo, subtitle=template.get("subtitle"), layout=layout)
    if layout in ("engineering", "letterhead", "compact"):
        return _build_tabular_invoice_pdf(invoice, customer, items, snapshot, logo=logo, subtitle=template.get("subtitle"), layout=layout)
    seller = snapshot.get("from") or {}
    buyer, ship = _invoice_recipients(snapshot)
    show_discount = snapshot.get("show_discount") is not False
    saved_lines = snapshot.get("lines") or []
    business = _text(seller.get("name") or snapshot.get("merchant_name") or "Business").upper()
    pdf = FPDF(format="A4", unit="mm")
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, 210, 28, "F")
    logo_image = decode_billing_logo(logo)
    seller_x = 12
    if logo_image is not None:
        pdf.image(logo_image, x=12, y=5, w=18, h=18, keep_aspect_ratio=True)
        seller_x = 33
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(seller_x, 6)
    pdf.cell(120 - seller_x, 8, business, align="L")
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_xy(120, 6)
    pdf.cell(78, 8, "TAX INVOICE", align="R")
    pdf.set_font("Helvetica", "", 8)
    header = []
    if seller.get("line1"):
        header.append(seller.get("line1"))
    locality = ", ".join(part for part in (seller.get("city"), seller.get("state"), seller.get("postal_code")) if part)
    if locality:
        header.append(locality)
    contact = " | ".join(part for part in (f"GSTIN: {seller['gstin']}" if seller.get("gstin") else "", f"Phone: {seller['phone']}" if seller.get("phone") else "") if part)
    if contact:
        header.append(contact)
    if seller.get("email"):
        header.append(f"Email: {seller['email']}")
    pdf.set_xy(seller_x, 14)
    pdf.multi_cell(120 - seller_x, 3.4, _text("\n".join(header[:3])))
    pdf.set_xy(120, 15)
    pdf.multi_cell(78, 4, _text(f"Invoice No: {invoice.invoice_no}\nInvoice Date: {_when(invoice.invoice_date)}\nDue Date: {_when(invoice.due_date)}"), align="R")

    y = 32
    supply = [
        _text(f"Place of Supply: {snapshot.get('place_of_supply') or buyer.get('state') or '—'}"),
        _text(f"Supply Type: {'Inter-state' if snapshot.get('treatment') == 'inter' else 'Exempt' if snapshot.get('treatment') == 'exempt' else 'Intra-state'}"),
    ]
    blocks = [("FROM / SELLER" if ship else "FROM", _party(seller, business))]
    buyer_lines = _party(buyer, customer.display_name if customer else "Buyer")
    if ship:
        blocks.extend([
            ("BUYER / BILL TO", buyer_lines),
            ("DELIVERY / SHIP TO", _party(ship, buyer.get("name") or "Ship to") + supply),
        ])
    else:
        blocks.append(("TO", buyer_lines + supply))
    box_w = 186 / len(blocks)
    pdf.set_draw_color(*LINE)
    pdf.set_fill_color(*CANVAS)
    pdf.rect(12, y, 186, 34, "FD")
    for index, (title, lines) in enumerate(blocks):
        x = 12 + index * box_w
        if index:
            pdf.line(x, y, x, y + 34)
        pdf.set_xy(x + 2, y + 2)
        pdf.set_text_color(*NAVY)
        pdf.set_font("Helvetica", "B", 8)
        pdf.cell(box_w - 4, 4, title)
        pdf.set_text_color(*INK)
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_xy(x + 2, y + 7)
        pdf.multi_cell(box_w - 4, 3.3, "\n".join(lines[:7]))
    y = 70
    pdf.set_text_color(*NAVY)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(12, y)
    pdf.cell(40, 5, "ITEM DETAILS")
    y += 6
    columns = [12, 58, 22, 16, 24, 22, 32] if show_discount else [12, 78, 24, 18, 26, 28]
    headers = ["S.No", "Description", "HSN/SAC", "Qty", "Rate", "Discount", "Taxable"] if show_discount else ["S.No", "Description", "HSN/SAC", "Qty", "Rate", "Taxable"]
    aligns = ["L", "L", "L", "R", "R", "R", "R"] if show_discount else ["L", "L", "L", "R", "R", "R"]

    def paint_header(top: float) -> float:
        pdf.set_fill_color(*NAVY)
        pdf.rect(12, top, 186, 7, "F")
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 7.5)
        x = 12
        for header_text, width in zip(headers, columns):
            pdf.set_xy(x, top + 1.5)
            pdf.cell(width, 4, header_text)
            x += width
        return top + 7

    y = paint_header(y)
    rows = saved_lines or [
        {
            "description": item.description,
            "hsn": "—",
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "discount": item.discount_amount,
            "taxable": item.line_total,
            "cgst": "0",
            "sgst": "0",
            "igst": item.tax_amount,
            "gst_rate": "0",
        }
        for item in items
    ]
    discount_total = Decimal("0")
    taxable_total = Decimal("0")
    tax_rows: list[tuple[str, Decimal]] = []
    pdf.set_font("Helvetica", "", 8)
    for index, line in enumerate(rows, start=1):
        if y > 250:
            pdf.add_page()
            y = paint_header(16)
        if index % 2 == 0:
            pdf.set_fill_color(*CANVAS)
            pdf.rect(12, y, 186, 6.5, "F")
        discount = Decimal(str(line.get("discount") or 0))
        taxable = Decimal(str(line.get("taxable") or line.get("total") or 0))
        discount_total += discount
        taxable_total += taxable
        rate = _rate(line.get("gst_rate"))
        half = _rate(Decimal(rate) / 2)
        for label, key in ((f"CGST @ {half}%", "cgst"), (f"SGST @ {half}%", "sgst"), (f"IGST @ {rate}%", "igst")):
            amount = Decimal(str(line.get(key) or 0))
            if amount:
                tax_rows.append((label, amount))
        cells = [str(index), _text(line.get("description") or "Item"), _text(line.get("hsn") or "—"), _text(line.get("quantity")), _money(line.get("unit_price"))]
        if show_discount:
            cells.append(_money(discount))
        cells.append(_money(taxable))
        pdf.set_text_color(*INK)
        x = 12
        for cell, width, align in zip(cells, columns, aligns):
            pdf.set_xy(x + 1, y + 1.2)
            pdf.cell(width - 2, 4, cell[:42], align=align)
            x += width
        y += 6.5
    pdf.set_fill_color(241, 245, 249)
    pdf.rect(12, y, 186, 6.5, "F")
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_xy(14, y + 1.2)
    pdf.cell(140, 4, "Subtotal")
    pdf.set_xy(150, y + 1.2)
    pdf.cell(46, 4, _money(taxable_total), align="R")
    y += 12
    grouped: dict[str, Decimal] = {}
    for label, amount in tax_rows:
        grouped[label] = grouped.get(label, Decimal("0")) + amount
    breakup = [f"Taxable Amount: Rs. {_money(taxable_total)}"]
    if show_discount:
        breakup.append(f"Discount: Rs. {_money(discount_total)}")
    breakup.extend(f"{label}: Rs. {_money(amount)}" for label, amount in grouped.items())
    breakup.append(f"Total GST: Rs. {_money(invoice.tax_total)}")
    pdf.set_text_color(*NAVY)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(12, y)
    pdf.cell(40, 5, "TAX BREAKUP")
    pdf.set_text_color(*INK)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_xy(12, y + 6)
    pdf.multi_cell(90, 4, "\n".join(breakup))
    totals = [("Subtotal", invoice.subtotal)]
    if show_discount:
        totals.extend([("Discount", discount_total or invoice.discount_total), ("Taxable value", taxable_total or invoice.subtotal)])
    totals.extend((label.split(" @ ")[0], amount) for label, amount in grouped.items())
    if Decimal(str(invoice.shipping_amount or 0)):
        totals.append(("Additional charges", invoice.shipping_amount))
    totals.append(("Grand Total", invoice.grand_total))
    totals_y = y
    for label, amount in totals:
        emphasize = label == "Grand Total"
        if emphasize:
            pdf.set_fill_color(*TEAL_BG)
            pdf.rect(118, totals_y, 80, 8, "F")
            pdf.set_text_color(*TEAL)
            pdf.set_font("Helvetica", "B", 11)
        else:
            pdf.set_text_color(*INK)
            pdf.set_font("Helvetica", "", 9)
        pdf.set_xy(120, totals_y + (1.5 if emphasize else 0))
        pdf.cell(40, 5, label)
        pdf.set_xy(150, totals_y + (1.5 if emphasize else 0))
        pdf.cell(46, 5, f"Rs. {_money(amount)}", align="R")
        totals_y += 9 if emphasize else 6
    y = max(y + 8 + len(breakup) * 4, totals_y) + 4
    pdf.set_text_color(*INK)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(12, y)
    pdf.cell(36, 5, "Amount in Words:")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_xy(48, y)
    pdf.multi_cell(150, 5, _text(_words(invoice.grand_total)))
    y = pdf.get_y() + 2
    terms = _text((invoice.notes or "").strip() or TERMS)
    pdf.set_fill_color(*CANVAS)
    pdf.set_draw_color(*LINE)
    pdf.rect(12, y, 186, 28, "FD")
    pdf.set_xy(15, y + 2)
    pdf.set_text_color(*NAVY)
    pdf.set_font("Helvetica", "B", 8)
    pdf.cell(40, 4, "DECLARATION")
    pdf.set_text_color(*INK)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_xy(15, y + 7)
    pdf.multi_cell(180, 4, _text(DECLARATION))
    pdf.set_x(15)
    pdf.set_font("Helvetica", "B", 8)
    pdf.cell(16, 4, "Terms:")
    pdf.set_font("Helvetica", "", 8)
    pdf.multi_cell(164, 4, terms)
    y = max(pdf.get_y() + 8, y + 36)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(12, y)
    pdf.cell(80, 5, "Customer Signature")
    pdf.set_xy(120, y)
    pdf.cell(70, 5, f"For {business}")
    pdf.set_draw_color(51, 65, 85)
    pdf.line(12, y + 16, 70, y + 16)
    pdf.line(120, y + 16, 178, y + 16)
    pdf.set_text_color(*MUTED)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_xy(12, y + 17)
    pdf.cell(60, 4, "Received By")
    pdf.set_xy(120, y + 17)
    pdf.cell(60, 4, "Authorized Signatory")
    pdf.set_text_color(*INK)
    pdf.set_xy(12, y + 24)
    pdf.cell(80, 5, "Thank you for your business!")
    return bytes(pdf.output())
