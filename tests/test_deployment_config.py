import os
import unittest
from unittest.mock import patch

from backend.config import LOCAL_CORS_ORIGINS, configured_cors_origins


class DeploymentConfigTests(unittest.TestCase):
    def test_local_cors_origins_without_override(self) -> None:
        with patch.dict(os.environ, {"CORS_ORIGINS": ""}):
            self.assertEqual(configured_cors_origins(), LOCAL_CORS_ORIGINS)

    def test_production_cors_origin(self) -> None:
        with patch.dict(os.environ, {"CORS_ORIGINS": "https://techcare-web.onrender.com"}):
            self.assertEqual(
                configured_cors_origins(), ("https://techcare-web.onrender.com",)
            )

    def test_cors_rejects_path(self) -> None:
        with patch.dict(os.environ, {"CORS_ORIGINS": "https://techcare-web.onrender.com/login"}):
            with self.assertRaises(ValueError):
                configured_cors_origins()


if __name__ == "__main__":
    unittest.main()
