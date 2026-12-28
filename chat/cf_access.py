"""Verify Cloudflare Access assertions at the chat origin."""
import asyncio
import re

import jwt


class Access:
    def __init__(self, team, audience, email):
        if not all(isinstance(s, str) and s.strip() for s in (team, audience, email)):
            raise ValueError("Cloudflare Access requires a team, audience and email")
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", team, re.I | re.ASCII):
            raise ValueError("Cloudflare Access team must be a single DNS label")
        self.issuer = f"https://{team.lower()}.cloudflareaccess.com"
        self.keys = jwt.PyJWKClient(self.issuer + "/cdn-cgi/access/certs", timeout=5)
        self.audience = audience
        self.email = email

    def _verify(self, token):
        header = jwt.get_unverified_header(token)
        if header.get("alg") != "RS256" or not header.get("kid"):
            return False
        key = self.keys.get_signing_key(header["kid"])
        claims = jwt.decode(token, key.key, algorithms=["RS256"], issuer=self.issuer,
                            audience=self.audience, options={"require": ["iss", "aud", "exp", "email"]})
        # Cloudflare sends the app tag in an array. Require this app alone.
        return claims["aud"] in (self.audience, [self.audience]) and claims["email"] == self.email

    async def allowed(self, token):
        if not isinstance(token, str) or not token:
            return False
        try:
            return await asyncio.to_thread(self._verify, token)
        except Exception:
            # Invalid assertions and unavailable signing keys both deny access.
            return False
