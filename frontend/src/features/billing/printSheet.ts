import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { BillPrintFormat } from '@/features/billing/printPreferences'
import thermalStyles from './thermalPrint.css?inline'

const SHEET_WIDTH = 794

function mountSheet(source: HTMLElement) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.position = 'fixed'
  host.style.left = '-12000px'
  host.style.top = '0'
  host.style.width = `${SHEET_WIDTH}px`
  host.style.background = '#ffffff'
  host.style.zIndex = '-1'
  host.innerHTML = source.innerHTML
  document.body.appendChild(host)
  return host
}

export async function downloadSheet(filename: string) {
  const source = document.getElementById('invoice-print')
  if (!source) return
  const host = mountSheet(source)
  try {
    if (document.fonts?.ready) await document.fonts.ready
    await Promise.allSettled(Array.from(host.querySelectorAll('img'), (image) => image.decode()))
    const canvas = await html2canvas(host, {
      scale: 3,
      backgroundColor: '#ffffff',
      useCORS: true,
      width: SHEET_WIDTH,
      windowWidth: 1280,
      scrollX: 0,
      scrollY: 0,
    })
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    const margin = 8
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const usableWidth = pageWidth - margin * 2
    const usableHeight = pageHeight - margin * 2
    const sliceHeight = Math.max(1, Math.floor((canvas.width * usableHeight) / usableWidth))
    let offset = 0
    let page = 0
    while (offset < canvas.height) {
      const height = Math.min(sliceHeight, canvas.height - offset)
      const slice = document.createElement('canvas')
      slice.width = canvas.width
      slice.height = height
      const context = slice.getContext('2d')
      if (!context) break
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, slice.width, slice.height)
      context.drawImage(canvas, 0, offset, canvas.width, height, 0, 0, canvas.width, height)
      if (page > 0) pdf.addPage()
      const heightMm = (height * usableWidth) / canvas.width
      pdf.addImage(slice.toDataURL('image/png'), 'PNG', margin, margin, usableWidth, heightMm)
      offset += height
      page += 1
    }
    const safeFilename = filename.replaceAll('/', '-')
    pdf.save(safeFilename.endsWith('.pdf') ? safeFilename : `${safeFilename}.pdf`)
  } finally {
    host.remove()
  }
}

export function downloadPdfBlob(pdf: Blob, filename: string) {
  const url = URL.createObjectURL(pdf)
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename.replaceAll('/', '-')}.pdf`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function printSheet(title: string, format: BillPrintFormat = 'a4') {
  const thermal = format !== 'a4'
  const source = document.getElementById(thermal ? 'thermal-bill-print' : 'invoice-print')
  if (!source) return
  const frame = document.createElement('iframe')
  frame.setAttribute('title', title)
  frame.style.position = 'fixed'
  frame.style.left = '-12000px'
  frame.style.top = '0'
  const width = format === 'thermal-58' ? '58mm' : format === 'thermal-80' ? '80mm' : '190mm'
  frame.style.width = width
  frame.style.height = '1123px'
  frame.style.border = '0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  const win = frame.contentWindow
  if (!doc || !win) {
    frame.remove()
    return
  }
  const styles = thermal ? thermalStyles : [...document.querySelectorAll('link[rel="stylesheet"], style')].map((node) => node.outerHTML).join('')
  const page = thermal ? 'size:auto;margin:0' : 'size:A4;margin:10mm'
  const print = async () => {
    await doc.fonts?.ready
    await Promise.allSettled(Array.from(doc.images, (image) => image.decode()))
    win.addEventListener('afterprint', () => frame.remove(), { once: true })
    win.focus()
    try {
      win.print()
    } finally {
      window.setTimeout(() => frame.remove(), 60_000)
    }
  }
  doc.open()
  doc.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">${thermal ? `<style>${styles}</style>` : styles}<style>@page{${page}}html,body{width:${width};margin:0;background:#fff}</style></head><body></body></html>`)
  doc.title = title
  for (const child of source.children) doc.body.appendChild(doc.importNode(child, true))
  win.addEventListener('load', () => void print(), { once: true })
  doc.close()
}
