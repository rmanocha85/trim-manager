// Ava Patient Lists report CSV. Shared by the TMG and OAT importers.
export function readRows(text){
  const lines=[]; let row=[],field='',quoted=false,closed=false;
  for(const ch of text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')){
    if(ch==='"'&&!quoted&&closed){field+='"';quoted=true;closed=false;continue;}
    if(ch==='"'&&quoted){quoted=false;closed=true;continue;}
    if(ch==='"'&&!field&&!closed){quoted=true;continue;}
    if(!quoted&&(ch===','||ch==='\n')){
      row.push(field);field='';closed=false;
      if(ch==='\n'){if(row.some(x=>x.trim()))lines.push(row);row=[];}
    }else{if(!quoted&&(closed||ch==='"'))throw Error('Malformed CSV field.');field+=ch;}
  }
  if(quoted)throw Error('Incomplete CSV.');
  row.push(field);if(row.some(x=>x.trim()))lines.push(row);
  return lines;
}
