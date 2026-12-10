import re
from urllib.parse import quote

import requests
from flask import current_app


CLOUDFLARE_RELAY = re.compile(r"turns?:turn\.cloudflare\.com:\d{1,5}(?:\?transport=(?:udp|tcp))?")


def cloudflare_turn_servers(ttl):
    key_id = current_app.config.get("MEETING_CLOUDFLARE_TURN_KEY_ID")
    secret = current_app.config.get("MEETING_CLOUDFLARE_TURN_KEY_SECRET")
    if not key_id or not secret:
        if key_id or secret:
            current_app.logger.warning("Cloudflare TURN requires both the key ID and secret.")
        return []

    try:
        response = requests.post(
            f"https://rtc.live.cloudflare.com/v1/turn/keys/{quote(key_id, safe='')}/credentials/generate-ice-servers",
            headers={"Authorization": f"Bearer {secret}"},
            json={"ttl": ttl},
            timeout=(1.5, 2.5),
            allow_redirects=False,
        )
        if not 200 <= response.status_code < 300:
            current_app.logger.warning("Cloudflare TURN credential request failed (HTTP %d).", response.status_code)
            return []
        servers = response.json()["iceServers"]
    except (requests.RequestException, ValueError, TypeError, KeyError):
        current_app.logger.warning("Cloudflare TURN credential request failed.")
        return []

    relays = []
    if isinstance(servers, list):
        for server in servers:
            if not isinstance(server, dict):
                continue
            username, credential = server.get("username"), server.get("credential")
            urls = server.get("urls")
            if isinstance(urls, str):
                urls = [urls]
            if not (isinstance(username, str) and username and isinstance(credential, str) and credential
                    and isinstance(urls, list)):
                continue
            relay_urls = [url for url in urls if isinstance(url, str) and CLOUDFLARE_RELAY.fullmatch(url)]
            if relay_urls:
                relays.append({"urls": relay_urls, "username": username, "credential": credential})
    if not relays:
        current_app.logger.warning("Cloudflare TURN returned no usable relay credentials.")
    return relays
