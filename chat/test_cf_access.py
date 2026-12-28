"""Exercise the origin verifier with local keys and an offline JWKS."""
from pathlib import Path
import sys
import time
import unittest
from unittest.mock import Mock

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cf_access import Access


class AccessTest(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        jwk = jwt.algorithms.RSAAlgorithm.to_jwk(cls.key.public_key(), as_dict=True)
        cls.jwks = {"keys": [dict(jwk, kid="unit", alg="RS256")]}

    def setUp(self):
        self.access = Access("test-team", "chat", "me@example.org")
        self.access.keys.fetch_data = Mock(return_value=self.jwks)
        self.claims = dict(iss="https://test-team.cloudflareaccess.com", aud=["chat"],
                           email="me@example.org", exp=int(time.time()) + 300)

    def token(self, **changes):
        return jwt.encode(dict(self.claims, **changes), self.key, algorithm="RS256", headers={"kid": "unit"})

    def test_configuration(self):
        self.assertEqual(self.access.keys.uri, self.claims["iss"] + "/cdn-cgi/access/certs")
        for team in ("", "one.two", "one/path", "-one", "one-", "x" * 64):
            with self.subTest(team=team), self.assertRaises(ValueError):
                Access(team, "chat", "me@example.org")
        with self.assertRaises(ValueError):
            Access("team", "", "me@example.org")
        with self.assertRaises(ValueError):
            Access("team", "chat", " ")

    async def test_valid_assertion(self):
        self.assertTrue(await self.access.allowed(self.token()))
        self.assertTrue(await self.access.allowed(self.token(aud="chat")))

    async def test_claims(self):
        for field in self.claims:
            claims = self.claims.copy()
            del claims[field]
            token = jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "unit"})
            with self.subTest(missing=field):
                self.assertFalse(await self.access.allowed(token))
        for change in (dict(iss="https://other.cloudflareaccess.com"), dict(aud=["other"]),
                       dict(aud=["chat", "other"]), dict(email="other@example.org"), dict(exp=1)):
            with self.subTest(change=change):
                self.assertFalse(await self.access.allowed(self.token(**change)))

    async def test_invalid_assertions(self):
        other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        for token in (None, "", "invalid", jwt.encode(self.claims, other, algorithm="RS256", headers={"kid": "unit"}),
                      jwt.encode(self.claims, self.key, algorithm="RS512", headers={"kid": "unit"})):
            self.assertFalse(await self.access.allowed(token))

    async def test_key_service_unavailable(self):
        self.access.keys.fetch_data.side_effect = TimeoutError
        self.assertFalse(await self.access.allowed(self.token()))


if __name__ == "__main__":
    unittest.main()
