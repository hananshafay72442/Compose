import re
from urllib.parse import quote

import requests
from flask import current_app


CLOUDFLARE_RELAY = re.compile(r"turns?:turn\.cloudflare\.com:\d{1,5}(?:\?transport=(?:udp|tcp))?")
METERED_DOMAIN = re.compile(r"[a-z0-9][a-z0-9_-]{0,62}\.metered\.live")
METERED_RELAY = re.compile(r"turns?:(?:[a-z0-9-]+\.)+metered\.(?:ca|live):\d{1,5}(?:\?transport=(?:udp|tcp))?")


def relay_servers(servers, allowed_url):
    if not isinstance(servers, list):
        return []
    relays = []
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
        relay_urls = [url for url in urls if isinstance(url, str) and allowed_url.fullmatch(url)]
        if relay_urls:
            relays.append({"urls": relay_urls, "username": username, "credential": credential})
    return relays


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

    relays = relay_servers(servers, CLOUDFLARE_RELAY)
    if not relays:
        current_app.logger.warning("Cloudflare TURN returned no usable relay credentials.")
    return relays


def metered_turn_servers(domain, api_key):
    if not METERED_DOMAIN.fullmatch(domain) or not api_key:
        current_app.logger.warning("Metered TURN requires an app hostname ending in .metered.live and a credential API key.")
        return []

    try:
        response = requests.get(
            f"https://{domain}/api/v1/turn/credentials",
            params={"apiKey": api_key},
            timeout=(1.5, 2.5),
            allow_redirects=False,
        )
        if not 200 <= response.status_code < 300:
            current_app.logger.warning("Metered TURN credential request failed (HTTP %d).", response.status_code)
            return []
        servers = response.json()
    except (requests.RequestException, ValueError):
        # The request URL contains the key, so avoid logging the exception.
        current_app.logger.warning("Metered TURN credential request failed.")
        return []

    relays = relay_servers(servers, METERED_RELAY)
    if not relays:
        current_app.logger.warning("Metered TURN returned no usable relay credentials.")
    return relays


def managed_turn_servers(ttl):
    domain = current_app.config.get("MEETING_METERED_TURN_DOMAIN", "").strip().lower()
    api_key = current_app.config.get("MEETING_METERED_TURN_API_KEY", "").strip()
    if domain or api_key:
        return metered_turn_servers(domain, api_key)
    return cloudflare_turn_servers(ttl)
