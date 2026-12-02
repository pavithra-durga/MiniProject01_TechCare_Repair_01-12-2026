import unittest

from pydantic import ValidationError

from backend.schemas import SparePartUseRequest


class SparePartRequestContractTests(unittest.TestCase):
    def test_request_uses_string_ids_and_integer_quantity(self) -> None:
        request = SparePartUseRequest.model_validate(
            {
                "order_id": "4c0b75b5-abeb-43b5-96b1-2c4eecf5ccda",
                "product_id": "20da7137-1f8a-48ac-8684-f0e9d20c918d",
                "quantity_used": 2,
            }
        )

        self.assertEqual(request.order_id, "4c0b75b5-abeb-43b5-96b1-2c4eecf5ccda")
        self.assertEqual(request.product_id, "20da7137-1f8a-48ac-8684-f0e9d20c918d")
        self.assertEqual(request.quantity_used, 2)

    def test_request_rejects_non_integer_quantities(self) -> None:
        for quantity in ("2", 2.0, 0):
            with self.subTest(quantity=quantity):
                with self.assertRaises(ValidationError):
                    SparePartUseRequest.model_validate(
                        {
                            "order_id": "order-1",
                            "product_id": "part-1",
                            "quantity_used": quantity,
                        }
                    )


if __name__ == "__main__":
    unittest.main()
