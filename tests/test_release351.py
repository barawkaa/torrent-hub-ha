"""Torrent Hub 3.5.2: version endpoint, no-cache app shell and static assets."""
from fastapi.testclient import TestClient
import pathlib,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'torrent-hub'/'app'))
import main

def test_html_and_filter_js_are_not_browser_cached():
    c=TestClient(main.app)
    page=c.get('/')
    js=c.get('/filters.js?v=3.5.2')
    version=c.get('/api/version')
    assert page.status_code==200 and js.status_code==200
    assert page.headers['cache-control'].startswith('no-store')
    assert js.headers['cache-control'].startswith('no-store')
    assert version.json()=={'version':'3.5.2'}
    assert 'id="appVersion"' in page.text
    assert 'filters.js?v=3.5.2' in page.text
    assert 'id="resultFilters" class="panel"' in page.text
    assert 'id="toggleFilters"' not in page.text
    assert 'name="query"' not in page.text or 'searchForm' in page.text
    assert c.get('/api/config').status_code==200
