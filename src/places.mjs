const simplify=text=>text.normalize('NFKC').toLowerCase().replace(/[\s·()（）-]/g,'');
const nicknames={
 '01':'东门 正门 大门 东大门','27':'西门 西大门','09':'图书馆 自习室 借书',
 '17':'田径场 操场 运动场 跑道 球场 足球场 夺旗','10':'东区饭堂 东区食堂 桃园饭堂',
 '29':'西区饭堂 西区食堂 桃蹊饭堂','05':'科技广场 迎新','02':'行政楼 报到处',
 '23':'剧院 大剧院','19':'游泳池','20':'篮球场'
};
export function matchesPlace(place,raw){
 const query=simplify(raw);
 if(!query)return true;
 const n=/^(\d{1,2})(号|号楼|栋)?$/.exec(query);
 if(n)return place.code===n[1].padStart(2,'0');
 const letter=place.name.match(/([A-K])\s*(?:栋|座|楼)?$/i)?.[1];
 const alias=[place.name,place.label,place.zone,nicknames[place.code]];
 if(letter){
   const prefix=place.name.split(letter)[0];
   const dorm=place.name.includes('学思苑');
   for(const suffix of ['栋','座','楼','幢','栋宿舍','宿舍']){
      alias.push(letter+suffix,prefix+letter+suffix);
   }
   if(dorm)alias.push('宿舍'+letter,'宿舍楼','学生公寓',place.zone+'宿舍',place.zone+letter+'栋');
 }
 return alias.filter(Boolean).some(x=>simplify(x).includes(query));
}
