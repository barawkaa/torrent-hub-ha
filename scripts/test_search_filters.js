/* Offline browser-free test of the observed-result filters. */
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const box={innerHTML:'',classList:{add(){},remove(){}},addEventListener(){}};
const ctx={window:{},Date:Date};
vm.runInNewContext(fs.readFileSync('torrent-hub/app/static/filters.js','utf8'),ctx);
const F=ctx.window.TorrentFilters;
const f=new F(box,function(){});
const items=[
  {title:'Отец / The Father (2020) BDRip 1080p Дубляж LostFilm',size:9*1073741824,seeders:40},
  {title:'Отец солдата (1964) Blu-ray 720p',size:5*1073741824,seeders:12},
  {title:'Отец невесты (1991) WEB-DL 2160p',size:50*1073741824,seeders:50}
];
f.setResults(items);
assert.equal(f.facets[0].year,'2020');
assert.equal(f.facets[1].year,'1964');
assert.notEqual(f.facets[0].year,f.facets[1].year);
assert(f.facets[0].voiceOptions.includes('LostFilm'));
assert.equal(f.facets[0].quality,'1080p');
f.selected.year='2020';
assert.equal(f.filter(items).length,1);
f.selected={};
f.minSize='7';f.maxSize='150';
assert.equal(f.filter(items).length,2);
const tv=[
 {title:'Пример Сезоны 1-4 [LostFilm] 1080p',size:40*1073741824,seeders:100},
 {title:'Пример S02E05 AniLibria 720p',size:1*1073741824,seeders:500},
 {title:'Пример Сезон 3 [NewStudio] 2160p',size:10*1073741824,seeders:100},
 {title:'Пример 2x04 озвучка: Необычная Студия 1080p',size:2*1073741824,seeders:10}
];
f.reset();f.setResults(tv);
assert.equal(JSON.stringify(f.facets[0].seasons),JSON.stringify([1,2,3,4]));
assert.equal(JSON.stringify(f.facets[1].seasons),JSON.stringify([2]));
assert.equal(JSON.stringify(f.facets[3].seasons),JSON.stringify([2]));
assert(f.facets[3].voiceOptions.includes('Необычная Студия'));
f.seasons=[2];assert.equal(f.filter(tv).length,3);
f.seasons=[2,3];assert.equal(f.filter(tv).length,1);
f.seasons=[];f.selected.voice='AniLibria';assert.equal(f.filter(tv).length,1);
f.reset();assert(F.bestScore(tv[2])>F.bestScore(tv[1]));
assert(F.bestScore({size:10*1073741824,seeders:100})>F.bestScore({size:1*1073741824,seeders:500}));
assert(F.bestScore({size:10*1073741824,seeders:100})>F.bestScore({size:150*1073741824,seeders:1}));
assert(!f.open);
console.log('PASS result-derived seasons, arbitrary voice, multi-season AND, quality, ranking and old filters');
