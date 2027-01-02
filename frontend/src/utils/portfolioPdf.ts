import type { Portfolio } from './portfolio.ts'
import { portfolioCoverage, projectType } from './portfolio.ts'

// The standard Helvetica font metrics (1000 units/em) for ASCII and Latin-1.
// No embedded fonts, dependencies, external assets, or network requests.
const regularWidths = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500]
const boldWidths = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,761,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]

const WIDTH = 595, HEIGHT = 842, MARGIN = 32, CONTENT = WIDTH-2*MARGIN, BOTTOM = 781
const palettes = {
  indigo: { accent:'#a5b4fc', bright:'#818cf8', wash:'#25294a', background:'#101525', card:'#192238', line:'#354361' },
  graphite: { accent:'#9cd6ff', bright:'#60a5fa', wash:'#20364a', background:'#10161e', card:'#1b2734', line:'#35495b' },
  teal: { accent:'#8ff7e3', bright:'#2dd4bf', wash:'#173e40', background:'#101e25', card:'#192e35', line:'#34535b' },
} as const
const INK='#f5f7ff', MUTED='#c0cce0', SUBTLE='#9aabc5'
const number = (value:number|null) => value===null ? 'N/A' : value.toLocaleString('en-US')

function printable(value:string) {
  return value.normalize('NFC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"')
    .replace(/[\u2013\u2014]/g,'-').replace(/\u2026/g,'...')
    // eslint-disable-next-line no-control-regex -- PDF standard fonts cannot encode control characters.
    .replace(/[\x00-\x1f\x7f-\x9f]/g,' ').replace(/[^\x20-\x7e\xa0-\xff]/gu,'?')
}
function literal(value:string) {
  return printable(value).replace(/[\\()\x80-\xff]/g,c=>c.charCodeAt(0)>=128?'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'):'\\'+c)
}
function textWidth(value:string,size:number,bold=false) {
  const metrics=bold?boldWidths:regularWidths
  return Array.from(value).reduce((total,c)=>total+(metrics[c.charCodeAt(0)-32]??556),0)*size/1000
}
function wrap(value:string,width:number,size:number,bold=false) {
  let remaining=printable(value).trim()
  const lines:string[]=[]
  while(remaining.length && textWidth(remaining,size,bold)>width) {
    let end=1
    while(end<remaining.length && textWidth(remaining.slice(0,end+1),size,bold)<=width) end++
    const space=remaining.lastIndexOf(' ',end)
    if(space>0) end=space
    lines.push(remaining.slice(0,end).trimEnd())
    remaining=remaining.slice(end).trimStart()
  }
  if(remaining) lines.push(remaining)
  return lines
}
function rgb(hex:string) {
  return [1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(' ')
}
const pt=(n:number)=>n.toFixed(2)
type Link={x:number;y:number;width:number;height:number;url:string}
type Page={commands:string[];links:Link[]}

/** Responsive-to-content, searchable vector PDF. Project cards never split across pages. */
export function createPortfolioPdf(portfolio:Portfolio,now=new Date()):Uint8Array<ArrayBuffer> {
  const p=palettes[portfolio.theme]??palettes.indigo
  const pages:Page[]=[]
  let page:Page={commands:[],links:[]}
  let y=0
  const text=(value:string,x:number,top:number,size:number,bold=false,color=INK)=>{
    page.commands.push(`${rgb(color)} rg BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${pt(x)} ${pt(HEIGHT-top-size)} Tm (${literal(value)}) Tj ET`)
  }
  const rect=(x:number,top:number,w:number,h:number,color:string,border?:string)=>{
    page.commands.push(`${rgb(color)} rg ${border?rgb(border)+' RG 0.7 w ':''}${pt(x)} ${pt(HEIGHT-top-h)} ${pt(w)} ${pt(h)} re ${border?'B':'f'}`)
  }
  const line=(x1:number,y1:number,x2:number,y2:number,color=p.line,weight=0.8)=>{
    page.commands.push(`${rgb(color)} RG ${weight} w ${pt(x1)} ${pt(HEIGHT-y1)} m ${pt(x2)} ${pt(HEIGHT-y2)} l S`)
  }
  const multiline=(lines:string[],x:number,top:number,size:number,leading:number,bold=false,color=INK)=>{
    lines.forEach((value,index)=>text(value,x,top+index*leading,size,bold,color))
  }
  const link=(url:string,x:number,top:number,w:number,h:number)=>{
    // Destinations only come from validated GitHub owner/repository paths.
    if(/^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}(?:\/[A-Za-z0-9_.-]{1,100})?$/.test(url))
      page.links.push({url,x,y:top,width:w,height:h})
  }
  const heading=(label:string,top:number)=>{
    rect(MARGIN,top+3,4,13,p.bright)
    text(label,MARGIN+13,top,15,true)
  }
  function finishPage() {
    line(MARGIN,793,WIDTH-MARGIN,793)
    text('Generated by GitScope  /  Public GitHub metadata',MARGIN,801,8,false,SUBTLE)
    text('Snapshot '+now.toISOString().slice(0,10)+' UTC  /  Language counts do not measure proficiency.',MARGIN,814,8,false,SUBTLE)
    text('PDF supports Latin-1; other glyphs appear as ?. HTML preserves Unicode.',MARGIN,826,7.5,false,SUBTLE)
    text('Page '+(pages.length+1),WIDTH-MARGIN-32,801,8,true,SUBTLE)
    pages.push(page)
  }
  function startPage(first:boolean) {
    page={commands:[],links:[]}
    rect(0,0,WIDTH,HEIGHT,p.background)
    rect(0,0,WIDTH,5,p.bright)
    text('GITSCOPE',MARGIN,24,13,true,p.accent)
    text('DEVELOPER PORTFOLIO',MARGIN+87,26,10,true,SUBTLE)
    line(MARGIN,49,WIDTH-MARGIN,49)
    if(first) {
      // Restrained vector circuit motif outside the title's text area.
      for(let i=0;i<4;i++){
        const x=WIDTH-MARGIN-16*i
        line(x,60,x-30,90,p.line,0.8)
        line(x-30,90,x-30,118,p.line,0.8)
        rect(x-32,118,4,4,p.bright)
      }
      const title=wrap(portfolio.title,CONTENT-86,30,true)
      multiline(title,MARGIN,67,30,34,true)
      y=67+title.length*34+5
      text('@'+portfolio.username+'  /  GitHub profile',MARGIN,y,12,true,p.accent)
      link(portfolio.profileUrl,MARGIN,y,Math.min(CONTENT,textWidth('@'+portfolio.username+'  /  GitHub profile',12,true)+8),16)
      y+=27
      if(portfolio.introduction) {
        const intro=wrap(portfolio.introduction,CONTENT,10.5)
        multiline(intro,MARGIN,y,10.5,15,false,MUTED)
        y+=intro.length*15+14
      }
      line(MARGIN,y,WIDTH-MARGIN,y)
      y+=15
    } else {
      const title=wrap(portfolio.title,CONTENT,15,true)
      multiline(title,MARGIN,61,15,19,true)
      y=61+title.length*19+14
    }
  }
  function ensure(height:number) {
    if(y+height>BOTTOM){finishPage();startPage(false)}
  }

  startPage(true)
  const tiles: [string,string][] = portfolio.stats
    ? [['Public repositories',number(portfolio.stats.publicRepos)],['Followers',number(portfolio.stats.followers)],['Selected projects',String(portfolio.projects.length)]]
    : [['Selected projects',String(portfolio.projects.length)]]
  const tileWidth=(CONTENT-10*(tiles.length-1))/tiles.length
  ensure(64)
  tiles.forEach(([label,value],i)=>{
    const x=MARGIN+i*(tileWidth+10)
    rect(x,y,tileWidth,54,p.card,p.line)
    rect(x,y,3,54,p.bright)
    text(label,x+13,y+9,10,false,MUTED)
    text(value,x+13,y+22,Math.min(24,(tileWidth-26)*24/textWidth(value,24,true)),true)
  })
  y+=66

  const unknown=portfolio.projects.length-portfolio.languages.reduce((sum,row)=>sum+row.count,0)
  const languages=[...portfolio.languages,...(unknown>0?[{name:'Not reported',count:unknown}]:[])]
  if(languages.length) {
    const colors=['#818cf8','#2dd4bf','#fbbf78','#eaa9fa','#63b9f3','#8fdda5','#f39b9b','#b4bfcf','#8291a8']
    const colWidth=(CONTENT-38)/2
    const layouts=languages.map((language,index)=>({
      ...language, color:colors[index%colors.length], lines:wrap(language.name,colWidth-46,9.5,true)
    }))
    const rows=[]
    for(let i=0;i<layouts.length;i+=2) rows.push(layouts.slice(i,i+2))
    const rowHeights=rows.map(row=>Math.max(...row.map(item=>item.lines.length))*12+9)
    const panelHeight=50+rowHeights.reduce((sum,h)=>sum+h,0)
    ensure(panelHeight+38)
    heading('Language distribution',y)
    y+=21
    rect(MARGIN,y,CONTENT,panelHeight,p.card,p.line)
    text('Primary languages by selected project count',MARGIN+13,y+10,10,false,MUTED)
    let barX=MARGIN+13
    const barWidth=CONTENT-26
    layouts.forEach(item=>{
      const w=barWidth*item.count/portfolio.projects.length
      rect(barX,y+29,w,8,item.color)
      barX+=w
    })
    let rowY=y+44
    rows.forEach((row,i)=>{
      row.forEach((item,j)=>{
        const x=MARGIN+13+j*(colWidth+12)
        rect(x,rowY+3,7,7,item.color)
        multiline(item.lines,x+11,rowY,9.5,12,true)
        const count=String(item.count)
        text(count,x+colWidth-textWidth(count,9.5,true),rowY,9.5,true,p.accent)
      })
      rowY+=rowHeights[i]
    })
    y+=panelHeight+12
  }

  const cardWidth=(CONTENT-12)/2
  function layoutCard(project:Portfolio['projects'][number]) {
    const name=wrap(project.name,cardWidth-26,14,true)
    const meta=wrap(projectType(project),cardWidth-26,9,true)
    const description=wrap(project.description||'No public description provided.',cardWidth-26,10)
    const tech=wrap(project.language??'Language not reported',cardWidth-26,9.5,true)
    const activity=wrap(number(project.stars)+' stars  /  '+number(project.forks)+' forks',cardWidth-26,9)
    const height=12+name.length*16+2+meta.length*11+5+description.length*12+9+tech.length*11+activity.length*11+10
    return {project,name,meta,description,tech,activity,height}
  }
  function drawCard(card:ReturnType<typeof layoutCard>,x:number,top:number,height:number) {
    rect(x,top,cardWidth,height,p.card,p.line)
    rect(x,top,cardWidth,2,p.bright)
    let at=top+12
    multiline(card.name,x+13,at,14,16,true)
    link(card.project.url,x+13,at,cardWidth-26,card.name.length*16)
    at+=card.name.length*16+2
    multiline(card.meta,x+13,at,9,11,true,p.accent)
    at+=card.meta.length*11+5
    multiline(card.description,x+13,at,10,12,false,MUTED)
    const bottom=top+height-10-card.activity.length*11-card.tech.length*11
    line(x+13,bottom-6,x+cardWidth-13,bottom-6)
    multiline(card.tech,x+13,bottom,9.5,11,true,p.accent)
    multiline(card.activity,x+13,bottom+card.tech.length*11,9,11,false,MUTED)
  }
  const cards=portfolio.projects.map(layoutCard)
  const projectHeader=(continued=false)=>{
    heading(continued?'Selected projects (continued)':'Selected projects',y)
    y+=22
    text(continued?'Project titles open GitHub repositories.':portfolioCoverage(portfolio)+'  /  Titles link to GitHub.',MARGIN,y,9,false,SUBTLE)
    y+=16
  }
  ensure(44+(cards.length?Math.max(...cards.slice(0,2).map(card=>card.height))+10:30))
  projectHeader()
  if(!cards.length){text('No projects selected.',MARGIN,y,11,false,MUTED);y+=28}
  for(let i=0;i<cards.length;i+=2) {
    const row=cards.slice(i,i+2), height=Math.max(...row.map(card=>card.height))
    if(y+height>BOTTOM){finishPage();startPage(false);projectHeader(true)}
    row.forEach((card,j)=>drawCard(card,MARGIN+j*(cardWidth+12),y,height))
    y+=height+10
  }
  finishPage()

  // ASCII streams and URI literals ensure offsets are byte-accurate.
  const objects:string[]=['<< /Type /Catalog /Pages 2 0 R >>','',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  const kids:number[]=[]
  for(const item of pages) {
    const pageId=objects.length+1, streamId=pageId+1
    kids.push(pageId)
    const stream=item.commands.join('\n')+'\n'
    const annotations=item.links.map((_,i)=>streamId+1+i)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R /Annots [${annotations.map(id=>id+' 0 R').join(' ')}] >>`)
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`)
    for(const a of item.links) objects.push(`<< /Type /Annot /Subtype /Link /Rect [${pt(a.x)} ${pt(HEIGHT-a.y-a.height)} ${pt(a.x+a.width)} ${pt(HEIGHT-a.y)}] /Border [0 0 0] /A << /S /URI /URI (${literal(a.url)}) >> >>`)
  }
  objects[1]=`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(id=>id+' 0 R').join(' ')}] >>`
  let pdf='%PDF-1.4\n'
  const offsets=[0]
  objects.forEach((object,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${object}\nendobj\n`})
  const startXref=pdf.length
  pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  offsets.slice(1).forEach(offset=>{pdf+=String(offset).padStart(10,'0')+' 00000 n \n'})
  pdf+=`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`
  return new Uint8Array(new TextEncoder().encode(pdf))
}
