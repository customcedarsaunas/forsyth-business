const fs=require('node:fs'),path=require('node:path');
const root=path.resolve('dist-web');
fs.copyFileSync('assets/jfe.png',path.join(root,'app-icon.png'));
fs.writeFileSync(path.join(root,'manifest.webmanifest'),JSON.stringify({name:'Forsyth Business',short_name:'Forsyth',id:'/',start_url:'/',scope:'/',display:'standalone',background_color:'#f2f3f3',theme_color:'#30383d',icons:[{src:'/app-icon.png',sizes:'any',type:'image/png',purpose:'any'}]}));
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<title>.*?<\/title>/s,'<title>Forsyth Business</title>').replace('</head>','<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/app-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Forsyth Business"><meta name="theme-color" content="#30383d"></head>');
fs.writeFileSync(path.join(root,'index.html'),html);
