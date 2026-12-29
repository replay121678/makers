// 시안에는 원글 주소가 없으므로 연습판 전용 주소를 연결합니다.
import { readFile } from 'node:fs/promises';
import { loadFixture } from '../src/build.mjs';

export async function sample() {
  const d = JSON.parse(await readFile(new URL('../design/sample.json',import.meta.url),'utf8'));
  const data = await loadFixture(), [previous] = data.weeks, week = d.measured;
  const names = new Map(d.wall.map((p,i)=>[p.who,'writer_'+i]));
  function cite(who,title) {
    if (!names.has(who)) names.set(who,'writer_'+names.size);
    const id = names.get(who);
    data.names['naver/'+id] = {name:who};
    return {url:`https://blog.naver.com/${id}/222000000001`,title};
  }
  const categories = ['생활','문화','여행','사회'];
  const models = ['GPT-6 Luna','Claude Haiku 5.5','Google AI Overviews','Naver AI Tab','Naver AI Briefing','Gemini'].map(name=>({name,model_id:name}));
  const results = d.field.map((f,i)=>{
    const category = i>=74?'life':i%5===0?'life':['culture','travel','society'][i%3];
    const question = {text:f.question,slug:'sample-'+i,categories:[category]};
    const responses = models.map(({model_id},j)=>{
      const citations = f.people.filter((_,index)=>index%6===j).map(name=>cite(name,d.wall.find(p=>p.who===name).title));
      const name = d.story.orgs[i%6], org = i<d.story.orgsNamed && j===0;
      return {model_id,status:'ok',citations,entities:org?[{name,rank:1,type:'company'}]:[],response_text:org?`이번에 살펴본 곳 가운데 ${name}도 있습니다.`:'연습 자료입니다.'};
    });
    return {question,responses,models,week_start:week};
  });
  const a = d.answer;
  results.unshift({question:{slug:'comics',text:a.question,categories:['culture']},models,week_start:week,
    responses:models.map(({model_id})=>({model_id,status:'ok',citations:a.credits.filter(c=>c.ai.includes(model_id)).map(c=>c.solo?cite(c.who,c.title):{url:'https://namu.wiki/w/comics',title:c.title}),response_text:model_id===a.ai?a.sentence:'연습 자료입니다.',entities:[{name:'바람의 집',rank:1}]}))});
  const f = structuredClone(previous.results[0]);
  f.week_start = week;
  results.push(f);
  // 없는 이름, 갈래를 바꾸는 경우, 이름이 같은 경우를 함께 봅니다.
  for (const [i,item] of d.empty.questions.entries()) {
    results.push({question:{slug:'void-'+i,text:item.question,categories:[i<3?'life':'society']},models,week_start:week,responses:[{model_id:item.ai,status:'ok',response_text:'연습 자료입니다.',citations:[],entities:[]}]});
  }
  const writer = {url:'https://same-id.tistory.com/1', title:d.person.titles[0]};
  data.names['tistory/same-id'] = {name:d.person.who};
  data.names['naver/same-id'] = {name:'같은 아이디'};
  results[1].responses[0].citations.push(writer,{url:'https://blog.naver.com/same-id/222000000011',title:'같은 아이디입니다.'});
  results[2].responses[0].citations.push({...writer,url:'https://same-id.tistory.com/2'});
  previous.results[0].responses[0].citations.push(writer);
  Object.assign(data.categories,{life:categories[0],culture:categories[1],travel:categories[2],society:categories[3]});
  data.weeks.unshift({week, results});
  return data;
}
