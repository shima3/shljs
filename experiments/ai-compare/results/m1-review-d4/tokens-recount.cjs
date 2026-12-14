// Recounts the tokens of the 16 D4 reviews (M1 and S9) from their transcripts,
// as rule 4 of the D6 and REFERENCE.md 3 round does: each assistant message
// once by its id, the four numbers of its usage. Run from results/:
//   node m1-review-d4/tokens-recount.cjs > m1-review-d4/tokens-recount.tsv
console.log(["machine","app","version","responses","output","input","cache_creation","cache_read","sum"].join("\t"));
const fs=require("fs");
for(const [dir,names] of [["m1-review-d4/review","m1-review-d4/review/names.tsv"],["s9-review-d4","s9-review-d4/names.tsv"]]){
  const map=Object.fromEntries(fs.readFileSync(names,"utf8").trim().split("\n").map(l=>l.split("\t")));
  for(const app of Object.keys(map).sort()){
    const f=`${dir}/${app}.transcript.jsonl`; if(!fs.existsSync(f)){console.log(dir,app,"no transcript");continue}
    const seen=new Set(); let o=0,i=0,cc=0,cr=0,n=0;
    for(const l of fs.readFileSync(f,"utf8").split("\n")){if(!l)continue;let j;try{j=JSON.parse(l)}catch{continue}
      const m=j.message; if(j.type!=="assistant"||!m||!m.usage||seen.has(m.id))continue; seen.add(m.id);n++;
      const u=m.usage;o+=u.output_tokens;i+=u.input_tokens;cc+=u.cache_creation_input_tokens||0;cr+=u.cache_read_input_tokens||0;}
    console.log([dir.split("/")[0],app,map[app],n,o,i,cc,cr,o+i+cc+cr].join("\t"));
  }
}
