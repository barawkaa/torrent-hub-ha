/* Regression: a season is explicit, not just a number near an episode or video codec. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{},Date:Date};
vm.runInNewContext(fs.readFileSync('torrent-hub/app/static/filters.js','utf8'),ctx);
const F=ctx.window.TorrentFilters;
const cases=[
 ['Рассказ служанки / The Handmaids Tale 2 сезон, 4 серия 1080p',[2]],
 ['Рассказ служанки 3 сезон (4 серия) 1080p',[3]],
 ['Рассказ служанки Сезон 4 (01-10 серии)',[4]],
 ['Рассказ служанки 4 сезон [LostFilm]',[4]],
 ['Рассказ служанки S04E03 1080p',[4]],
 ['Рассказ служанки S03E04 1080p',[3]],
 ['Рассказ служанки Сезоны 1-5 [1080p]',[1,2,3,4,5]],
 ['Рассказ служанки S01-S05 WEB-DL',[1,2,3,4,5]],
 ['Рассказ служанки 1-5 сезоны [1080p]',[1,2,3,4,5]],
 ['Рассказ служанки Сезоны 1,2,3,4,5',[1,2,3,4,5]],
 ['Рассказ служанки 2x04 [1080p]',[2]],
 ['Рассказ служанки 2x264 1080p',[]],
 ['Название фильма 2024 4K x264 23.976 FPS',[]],
 ['Название фильма [01-20] 1080p x265',[]],
 ['Название фильма WEB-DL DD5.1 x264',[]],
 ['Название фильма (2023) UHD HDR10 5.1',[]],
 ['Рассказ служанки 4-я серия 3 сезона',[3]],
 ['Название фильма 23 серия',[]],
 ['Рассказ служанки Season 2, Episode 4',[2]],
 ['Рассказ служанки 4-й сезон',[4]],
 ['Название фильма часть 2 (2024)',[]],
 ['Название фильма 1080p x264 / 4x1080',[]],
];
for(const [title,expected] of cases){
  const got=Array.from(F.observe({title}).seasons);
  assert.deepEqual(got,expected,'Season extraction: '+title);
}
const node={innerHTML:'',classList:{remove(){},add(){}},addEventListener(){}};
const f=new F(node,function(){});
const search=[
 {title:'Рассказ служанки 2 сезон, 4 серия',seeders:75,size:2000000000},
 {title:'Рассказ служанки 3 сезон (4 серия)',seeders:52,size:2000000000},
 {title:'Рассказ служанки S04E01',seeders:30,size:2000000000},
 {title:'Рассказ служанки Сезоны 1-5',seeders:55,size:12000000000},
 {title:'Рассказ служанки x264 1080p 2024',seeders:40,size:2000000000}
];
f.setResults(search);
f.seasons=[4];
assert.deepEqual(f.filter(search).map(x=>x.title),[search[2].title,search[3].title],
 'Season 4 must exclude episodes numbered 4 of seasons 2 and 3');
f.seasons=[2,4];
assert.deepEqual(f.filter(search).map(x=>x.title),[search[3].title],
 'Multiple chosen seasons must be included in the release');
f.reset();
f.setResults([{title:'Совершенно обычный фильм (2024) x264 4K 23.976 FPS'}]);
assert(node.innerHTML.includes('Нет данных о сезонах'));
assert(!node.innerHTML.includes('data-season="'));
const html=fs.readFileSync('torrent-hub/app/static/index.html','utf8');
assert(html.includes('v3.5.2')&&html.includes('filters.js?v=3.5.2'));
console.log('PASS: '+cases.length+' season-title regressions, selected-season correctness, movie without seasons');
