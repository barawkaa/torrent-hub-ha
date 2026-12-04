"""Lightweight, on-demand poster URL lookup. Never downloads or persists images.

Cinemeta is a keyless Stremio catalog, not a local database.
Network errors return empty strings; sending torrents must never depend on posters.
"""
from __future__ import annotations

import asyncio
import re
from difflib import SequenceMatcher
from urllib.parse import quote, urlsplit

import httpx

ALLOWED_POSTER_DOMAINS = (
    "image.tmdb.org", "images.metahub.space", "static.tvmaze.com",
    "m.media-amazon.com", "images-na.ssl-images-amazon.com",
    "image.tmdb.org", "img.omdbapi.com", "media.themoviedb.org",
)
_CINEMETA = "https://v3-cinemeta.strem.io"


def valid_poster(url: str) -> str:
    """Only public HTTPS poster references. URLs are never fetched in HA."""
    if not isinstance(url,str) or len(url)>1800:return ""
    try:parts=urlsplit(url)
    except ValueError:return ""
    host=(parts.hostname or "").lower()
    if parts.scheme!="https" or not host or parts.username or parts.password:
        return ""
    if host not in ALLOWED_POSTER_DOMAINS:return ""
    return url


def search_terms(item: dict) -> list[str]:
    terms=[]
    for field in ("originalname","name","title"):
        raw=str(item.get(field) or "")
        if not raw:continue
        # Torrent aliases frequently use "Russian / Original name" syntax.
        for segment in raw.split(" / "):
            s=re.sub(r"[\[(](?:19|20)\d{2}[\])]", " ",segment)
            s=re.split(r"\b(?:S\d{1,2}(?:E\d{1,3})?|season|сезон|2160p|1080p|720p|4K|Blu.?ray|BDRip|WEB.?DL|WEBRip|DVDRip|x26[45]|HEVC|HDR)\b",s,1,flags=re.I)[0]
            s=re.sub(r"[\[(].*$","",s).strip(" ._-|")
            s=" ".join(s.split())
            if len(s)>=3 and s not in terms and len(s)<=90:terms.append(s)
    return terms[:3]


def norm(name: str) -> str:
    return re.sub(r"[^\w]+"," ",name.lower().replace("ё","е")).strip()


def match_score(query: str, candidate: str) -> float:
    x,y=norm(query),norm(candidate)
    if not x or not y:return 0.0
    if x==y:return 1.0
    return SequenceMatcher(None,x,y).ratio()


def choose_poster(data, names: list[str], year: int | None = None) -> str:
    if not isinstance(data,dict):return ""
    options=data.get("metas")
    if not isinstance(options,list):return ""
    candidates=[]
    for item in options[:15]:
        if not isinstance(item,dict):continue
        poster=valid_poster(str(item.get("poster") or ""))
        if not poster:continue
        name=str(item.get("name") or "")
        score=max((match_score(q,name) for q in names),default=0)
        release=str(item.get("releaseInfo") or item.get("year") or "")
        if year and str(year) in release:score+=0.12
        if year and re.search(r"\b(?:19|20)\d{2}\b",release) and str(year) not in release:
            score-=0.2
        if score>=0.84:candidates.append((score,poster))
    return max(candidates,default=(0,""))[1]


def source_poster(item: dict) -> str:
    return valid_poster(str(item.get("poster") or ""))


def is_tv(item:dict) -> bool:
    tags=" ".join(str(x) for x in item.get("content_types",[]) if x)
    title=str(item.get("title") or "")
    return bool(re.search(r"\bS\d{1,2}E?\d{0,3}\b|сезон|season|сериал|(?:TV|OVA)\b",title+" "+tags,re.I))


async def find_poster(item: dict, timeout_s: float = 3.5) -> str:
    saved=source_poster(item)
    if saved:return saved
    terms=search_terms(item)
    if not terms:return ""
    year=item.get("release_year")
    try:year=int(year) if year else None
    except (ValueError,TypeError):year=None
    types=("series",) if is_tv(item) else ("movie","series")
    # All requests are short-lived and concurrent, with a hard total deadline.
    async def lookup(kind:str,term:str,client:httpx.AsyncClient):
        url=f"{_CINEMETA}/catalog/{kind}/top/search={quote(term,safe='')}.json"
        try:
            r=await client.get(url,follow_redirects=False)
            r.raise_for_status()
            if len(r.content)>500_000:return ""
            return choose_poster(r.json(),terms,year)
        except (httpx.HTTPError,ValueError,TypeError):
            return ""
    async def attempt():
        async with httpx.AsyncClient(trust_env=False,timeout=httpx.Timeout(3.0,connect=2.0)) as client:
            # Favor original-language name if available, then Russian/other alias.
            requests=[lookup(kind,terms[0],client) for kind in types]
            if len(terms)>1:requests.append(lookup(types[0],terms[-1],client))
            found=await asyncio.gather(*requests,return_exceptions=True)
            return next((s for s in found if isinstance(s,str) and s),"")
    try:return await asyncio.wait_for(attempt(),timeout=timeout_s)
    except (asyncio.TimeoutError,httpx.HTTPError,ValueError):return ""


def category_for(item: dict) -> str:
    if is_tv(item):return "tv"
    tags=" ".join(str(x) for x in item.get("content_types",[]) if x)
    if re.search(r"фильм|movie",tags,re.I):return "movie"
    return ""
