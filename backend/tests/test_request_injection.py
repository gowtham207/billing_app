import unittest

from app.main import app


class RequestInjectionTest(unittest.TestCase):
    def test_http_request_is_not_exposed_as_a_query_parameter(self):
        paths = app.openapi()["paths"]
        self.assertIn("post", paths["/api/v1/crm/customers"])
        unexpected = [
            f"{method.upper()} {path}"
            for path, operations in paths.items()
            for method, operation in operations.items()
            if any(
                parameter["in"] == "query" and parameter["name"] == "request"
                for parameter in operation.get("parameters", [])
            )
        ]
        self.assertEqual(unexpected, [])
