"""Torrent Hub 3.5: on-demand poster and TorrServer delivery regression tests."""
import asyncio
import pathlib
import sys
import time

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'torrent-hub'/'app'))
import main
from poster_lookup import valid_poster, choose_poster, search_terms, category_for, is_tv, match_score

HASH='a'*40
POSTER='https://image.tmdb.org/t/p/w300/father.jpg'


def test_poster_url_security_and_selection():
    assert valid_poster(POSTER)==POSTER
    assert valid_poster('http://127.0.0.1/image.png')==''
    assert valid_poster('https://localhost/a.jpg')==''
    assert valid_poster('https://evil.example/x.jpg')==''
    assert match_score('The Father','The Father')==1
    assert choose_poster({'metas':[
        {'name':'The Father 2','poster':'https://image.tmdb.org/t/p/w300/wrong.jpg','releaseInfo':'2024'},
        {'name':'The Father','poster':POSTER,'releaseInfo':'2020'}]},
        ['The Father'],2020)==POSTER
    assert choose_poster({'metas':[{'name':'Father of the Bride','poster':POSTER}]},
                         ['The Father'])==''


def test_search_terms_and_series_kind():
    series={'title':'Пример / The Sample S02E04 LostFilm 1080p','content_types':['сериал']}
    terms=search_terms(series)
    assert 'The Sample' in terms
    assert is_tv(series)
    assert category_for(series)=='tv'
    assert category_for({'title':'A film (2024)','content_types':['фильм']})=='movie'
    assert category_for({'title':'Техническое видео без категории'})==''
    assert 'The Father' in search_terms({'title':'Отец / The Father (2020) BDRip 1080p'})


def test_poster_only_remote_url_no_image_storage(monkeypatch):
    cfg=main.defaults()
    monkeypatch.setattr(main,'config',cfg)
    entry={'title':'The Father (2020)','magnet':'magnet:?xt=urn:btih:'+HASH,
           'poster':'','source':'RuTor','hash':HASH,'content_types':['фильм']}
    main.SEARCH_CACHE['poster-v35']=(time.monotonic(),entry)
    asked=[]
    async def lookup(item):
        asked.append(item['title'])
        return POSTER
    monkeypatch.setattr(main,'find_poster',lookup)
    response=asyncio.run(main.prepare_poster(main.Resolve(id='poster-v35')))
    assert response['found'] and response['poster']==POSTER
    assert entry['poster']==POSTER
    assert asked==['The Father (2020)']
    main.SEARCH_CACHE.pop('poster-v35',None)


def test_torrserver_send_with_poster_and_device_success_failure(monkeypatch):
    cfg=main.defaults()
    cfg['servers']=[{'id':'one','name':'TV','url':'http://192.168.1.148:8090',
                     'username':'','password':''}]
    monkeypatch.setattr(main,'config',cfg)
    entry={'title':'The Father','magnet':'magnet:?xt=urn:btih:'+HASH,
           'poster':POSTER,'hash':HASH,'content_types':['фильм']}
    main.SEARCH_CACHE['delivery-v35']=(time.monotonic(),entry)
    sent=[]
    class FakeResponse:
        def raise_for_status(self):pass
    class Client:
        def __init__(self,**kwargs):pass
        async def __aenter__(self):return self
        async def __aexit__(self,*args):pass
        async def post(self,url,json):
            sent.append((url,json))
            return FakeResponse()
    monkeypatch.setattr(main.httpx,'AsyncClient',Client)
    response=asyncio.run(main.send(main.Send(id='delivery-v35',server_ids=['one'])))
    assert response['results']==[{'id':'one','ok':True}]
    assert sent[0][1]['poster']==POSTER
    assert sent[0][1]['category']=='movie'
    assert sent[0][1]['save_to_db'] is True
    assert sent[0][0]=='http://192.168.1.148:8090/torrents'
    response=asyncio.run(main.send(main.Send(id='delivery-v35',server_ids=['missing'])))
    assert response['results'][0]['ok'] is False
    main.SEARCH_CACHE.pop('delivery-v35',None)
