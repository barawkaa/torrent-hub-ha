/* Torrent Hub 3.5.2: simple, result-derived filters. No database or saved preferences.
   Android 9 WebView compatible; all parsing happens in the browser. */
(function () {
  'use strict';
  var ALL='__all__', UNKNOWN='__unknown__', GB=1073741824;
  var fields=[['year','Год выпуска'],['quality','Качество'],['voice','Озвучка']];
  function clean(x){return String(x==null?'':x).trim();}
  function html(x){return clean(x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function tokens(x){return clean(x).replace(/[_.]+/g,' ');}
  function observedYear(item,title){
    var n=Number(item.release_year||0);
    if(n>=1888&&n<=new Date().getFullYear()+2)return String(n);
    var m=title.match(/(?:^|[\s([])((?:19|20)\d{2})(?=[\s)\]])/);
    return m?m[1]:'';
  }
  function qualityOf(item,title){
    var q=clean(item.video_quality);
    var m=q.match(/(?:^|[^\d])(2160|1080|720|480)p?\b/i)||
      title.match(/(?:^|[^\d])(2160|1080|720|480)p?\b/i);
    if(m)return m[1]==='2160'?'2160p':m[1]+'p';
    if(/(?:^|[\s.([])4K(?:[\s.)\]]|$)/i.test(title))return '2160p';
    return '';
  }
  function seasonsOf(item,title){
    // Only explicit season labels count: numbers of episodes, codecs and years are never seasons.
    var found={},m,i,source=String(title||'').replace(/[_.]+/g,' ');
    function add(n){n=Number(n);if(Number.isInteger(n)&&n>=1&&n<=50)found[n]=true;}
    function range(a,b){a=Number(a);b=Number(b);if(a>=1&&b>=a&&b<=50)for(var n=a;n<=b;n++)add(n);}
    var ranges=[
      // Explicit S01-S05, never ambiguous S01-05 (could refer to episodes).
      /(?:^|[\s([{,;])S0*(\d{1,2})\s*[-–—]\s*S0*(\d{1,2})(?!\d)/gi,
      /(?:^|[\s([{,;])(?:сезоны|сезонов|seasons)\s*[:№#]?\s*0*(\d{1,2})\s*[-–—]\s*0*(\d{1,2})(?=$|[\s)\]},;:/\\-])/gi,
      /(?:^|[\s([{,;])0*(\d{1,2})\s*[-–—]\s*0*(\d{1,2})\s+(?:сезон(?:а|ы|ов)?|seasons?)(?=$|[\s)\]},;:/\\-])/gi
    ];
    for(i=0;i<ranges.length;i++)while((m=ranges[i].exec(source))!==null)range(m[1],m[2]);
    // Lists require plural "сезоны"/"seasons". "Сезон 2, 4 серия" => ONLY season 2.
    var lists=/(?:^|[\s([{,;])(?:сезоны|сезонов|seasons)\s*[:№#]?\s*(\d{1,2}(?:\s*[,;+]\s*\d{1,2})+)(?=$|[\s)\]},;:/\\-])/gi;
    while((m=lists.exec(source))!==null)m[1].split(/[,;+]/).forEach(add);
    var singles=[
      // Standalone S01 and S01E04. No "S 23", no partial match within another word.
      /(?:^|[\s([{,;])S0*(\d{1,2})(?:E0*\d{1,3})?(?=$|[\s)\]},;:/\\-])/gi,
      // A 2-digit episode such as "2x04" is valid; "2x264" is NOT a season indicator.
      /(?:^|[\s([{,;])0*([1-9]\d?)[xх]0*([1-9]\d?)(?=$|[\s)\]},;:/\\-])/gi,
      /(?:^|[\s([{,;])(?:сезон(?:а|ы|ов)?|сез\.|seasons?)\s*[:№#]?\s*0*(\d{1,2})(?=$|[\s)\]},;:/\\-])/gi,
      /(?:^|[\s([{,;])0*(\d{1,2})(?:-й|й)?\s+(?:сезон|сезона|season)(?=$|[\s)\]},;:/\\-])/gi
    ];
    for(i=0;i<singles.length;i++)while((m=singles[i].exec(source))!==null)add(m[1]);
    if(Array.isArray(item.seasons))item.seasons.forEach(function(n){if(/^\d{1,2}$/.test(String(n)))add(n);});
    else if(/^\d{1,2}$/.test(String(item.seasons||'')))add(item.seasons);
    if(/^\d{1,2}$/.test(String(item.season||'')))add(item.season);
    return Object.keys(found).map(Number).sort(function(a,b){return a-b;});
  }
  function voicesOf(item,title){
    var speech=clean(item.voices),all=title+' '+speech,found=[];
    function add(s){
      s=clean(s).replace(/^(?:озвучка|студия|перевод|voice|dub)\s*[:=-]\s*/i,'');
      s=s.replace(/^[\s([{"']+|[\s)\]}"']+$/g,'').trim();
      if(!s||s.length>55||/^(?:rus|eng|russian|english|ru|en|mvo|avo|dvo|пм|лм|ап|звук|нет|неизвестно)$/i.test(s))return;
      if(/^(?:\d{3,4}p|web.?dl|webrip|bdrip|bluray|x26[45]|hevc|hdr|dd[p+]?|s\d{1,2}|audio)$/i.test(s))return;
      if(found.indexOf(s)<0)found.push(s);
    }
    var known=[
      ['LostFilm',/lost[\s.-]?film/i],['NewStudio',/new[\s.-]?studio/i],
      ['HDrezka Studio',/hdrezka/i],['Кубик в Кубе',/кубик\s*в\s*кубе/i],
      ['Jaskier',/jaskier/i],['ColdFilm',/cold[\s.-]?film/i],
      ['BaibaKo',/baiba[ko]+/i],['AniLibria',/ani[\s.-]?libria/i],
      ['AniDub',/ani[\s.-]?dub/i],['AniStar',/ani[\s.-]?star/i],
      ['SHIZA Project',/shiza/i],['StudioBand',/studio[\s.-]?band|студийн(?:ая|ой)\s+банд/i],
      ['TVShows',/tv[\s.-]?shows/i],['Flarrow Films',/flarrow/i],
      ['RuDub',/ru[\s.-]?dub/i],['Кравец',/кравец/i]
    ];
    known.forEach(function(a){if(a[1].test(all))add(a[0]);});
    if(speech){
      speech.split(/[,;|]/).forEach(function(v){
        var m=v.match(/\(([^)]+)\)/);
        if(m)add(m[1]);
        else if(!/^(?:дубляж|дублирован|многоголос|одноголос|оригиналь|rus|eng|russian|english|пм|лм|MVO|DVO)/i.test(v))add(v);
      });
    }
    var re=/(?:озвучк(?:а|и|ой)|студия\s+озвучки|voice|dub(?:bed)?\s+by)\s*[:=]\s*([^\]\[()|;,]{2,55})/ig,m;
    while((m=re.exec(title))!==null)add(m[1].replace(/\s+(?:2160p|1080p|720p|480p|4K|WEB.?DL|BDRip|x26[45])\b.*$/i,''));
    if(/дубляж|дублирован/i.test(all))add('Дубляж');
    else if(/многоголос|(?:^|[\s([])MVO(?:[\s)\]]|$)/i.test(all))add('Многоголосый');
    return found;
  }
  function observe(item){
    var title=tokens(item.title),voiceOptions=voicesOf(item,title);
    return {year:observedYear(item,title),quality:qualityOf(item,title),
      voiceOptions:voiceOptions,voice:voiceOptions[0]||'',seasons:seasonsOf(item,title)};
  }
  function bestScore(item){
    // Size matters but saturates at 30 GB: a 150-GB torrent with 1 seeder is not "best".
    var size=Math.min(30,Math.max(0,Number(item.size||0)/GB));
    var seeds=Math.max(0,Number(item.seeders||0));
    return Math.log(1+seeds)/Math.LN2 + 1.6*Math.log(1+size)/Math.LN2 - (seeds===0?8:0);
  }
  function TorrentFilters(node,changed){
    this.node=node;this.changed=changed;this.items=[];this.facets=[];
    this.selected={};this.seasons=[];this.minSize='';this.maxSize='';this.minSeeds='';
    var self=this;
    node.addEventListener('change',function(ev){
      var season=ev.target.getAttribute('data-season');
      if(season!==null){
        var n=Number(season),pos=self.seasons.indexOf(n);
        if(ev.target.checked&&pos<0)self.seasons.push(n);
        if(!ev.target.checked&&pos>=0)self.seasons.splice(pos,1);
        self.changed();return;
      }
      var field=ev.target.getAttribute('data-filter');
      if(!field)return;
      if(field==='minSize')self.minSize=ev.target.value;
      else if(field==='maxSize')self.maxSize=ev.target.value;
      else if(field==='minSeeds')self.minSeeds=ev.target.value;
      else self.selected[field]=ev.target.value;
      self.changed();
    });
    node.addEventListener('click',function(ev){
      if(ev.target.getAttribute('data-reset-filters')!==null){
        self.reset();self.render();self.changed();
      }
    });
  }
  TorrentFilters.prototype.reset=function(){
    this.selected={};this.seasons=[];this.minSize='';this.maxSize='';this.minSeeds='';
  };
  TorrentFilters.prototype.setResults=function(items){
    this.items=items||[];this.facets=this.items.map(observe);
    this.render();
  };
  TorrentFilters.prototype.filter=function(items){
    var self=this;
    return items.filter(function(item,index){
      var meta=self.facets[index]||observe(item),key,selected;
      for(key in self.selected){
        selected=self.selected[key];
        if(!selected||selected===ALL)continue;
        if(key==='voice'){
          if(selected===UNKNOWN?(meta.voiceOptions.length>0):meta.voiceOptions.indexOf(selected)<0)return false;
        }else if((meta[key]||UNKNOWN)!==selected)return false;
      }
      // When several seasons are selected, the release must contain all of them.
      if(self.seasons.length&&!self.seasons.every(function(n){return meta.seasons.indexOf(n)>=0;}))return false;
      var size=Number(item.size||0)/GB,seeds=Number(item.seeders||0);
      if(self.minSize!==''&&(!item.size||size<Number(self.minSize)))return false;
      if(self.maxSize!==''&&(!item.size||size>Number(self.maxSize)))return false;
      if(self.minSeeds!==''&&seeds<Number(self.minSeeds))return false;
      return true;
    });
  };
  TorrentFilters.prototype.render=function(){
    // Filters are always visible, even before the first search or without metadata.
    this.node.classList.remove('hidden');
    var self=this,controls=fields.map(function(f){
      var key=f[0],values=[];
      self.facets.forEach(function(meta){
        var candidates=key==='voice'?(meta.voiceOptions.length?meta.voiceOptions:[UNKNOWN]):[meta[key]||UNKNOWN];
        candidates.forEach(function(value){if(values.indexOf(value)<0)values.push(value);});
      });
      if(values.length===0||(values.length===1&&values[0]===UNKNOWN))
        return '<label class="field"><span>'+html(f[1])+'</span><select disabled><option>Нет данных</option></select></label>';
      values.sort(function(a,b){return a.localeCompare(b,'ru',{numeric:true});});
      var options=['<option value="'+ALL+'">Все</option>'].concat(values.map(function(v){
        return '<option value="'+html(v)+'"'+(self.selected[key]===v?' selected':'')+'>'+html(v===UNKNOWN?'Не определено':v)+'</option>';
      }));
      return '<label class="field"><span>'+html(f[1])+'</span><select data-filter="'+key+'">'+options.join('')+'</select></label>';
    }).filter(Boolean);
    var available=[],seasonsHtml='';
    self.facets.forEach(function(meta){meta.seasons.forEach(function(s){if(available.indexOf(s)<0)available.push(s);});});
    available.sort(function(a,b){return a-b;});
    if(available.length){
      seasonsHtml='<div class="foot"><div class="muted" style="margin-bottom:8px">Сезоны (можно выбрать несколько; раздача должна содержать все выбранные)</div>'+
        '<div class="flex">'+available.map(function(s){return '<label class="check source-option"><input type="checkbox" data-season="'+s+'"'+(self.seasons.indexOf(s)>=0?' checked':'')+'> '+s+'</label>';}).join('')+'</div></div>';
    }else{
      seasonsHtml='<div class="foot"><div class="muted" style="margin-bottom:8px">Сезоны</div>'+
        '<div class="muted">Нет данных о сезонах в текущей выдаче</div></div>';
    }
    this.node.innerHTML='<div class="flex between"><b>Фильтры по найденным раздачам</b>'+
      '<button class="btn small" type="button" data-reset-filters>Сбросить</button></div>'+
      seasonsHtml+'<div class="two foot">'+controls.join('')+'</div>'+
      '<p class="muted foot">'+(this.items.length?'Применяются мгновенно, без повторного поиска. Неизвестные параметры не угадываются.':'Выполни поиск — доступные параметры появятся здесь автоматически.')+'</p>';
  };
  TorrentFilters.bestScore=bestScore;
  TorrentFilters.observe=observe;
  window.TorrentFilters=TorrentFilters;
})();
