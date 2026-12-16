// Original decorative scenes. These drawings never consume location or place data.
// Paint once in a fixed coordinate space, including the grain of the print.
function studio(canvas, width, height, seed) {
    canvas.width = width * 2;
    canvas.height = height * 2;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const pick = list => list[Math.floor(random() * list.length)];
    function gradient(y, h, ...colors) {
        const g = c.createLinearGradient(0, y, 0, y + h);
        colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
        return g;
    }
    function box(x, y, w, h, color) {
        c.fillStyle = color;
        c.fillRect(x, y, w, h);
    }
    function dot(x, y, r, color, ry = r) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
        c.fill();
    }
    function glow(x, y, r, color = '#ffb341') {
        const light = c.createRadialGradient(x,y,0,x,y,r);
        light.addColorStop(0, color + 'cc');
        light.addColorStop(0.34, color + '50');
        light.addColorStop(1, color + '00');
        dot(x,y,r,light);
    }
    function path(color, points, line = 0) {
        c.beginPath();
        for (let i=0; i<points.length; i+=2) c.lineTo(points[i],points[i+1]);
        if (line) {
            c.lineWidth = line;
            c.strokeStyle = color;
            c.stroke();
        } else {
            c.fillStyle = color;
            c.fill();
        }
    }
    function leaves(x,y,w,h,n,colors) {
        for (let i=0;i<n;i++) {
            const a=random()*6.28, d=Math.sqrt(random());
            const r=1+random()*w/6;
            dot(x+w*d*Math.cos(a),y+h*d*Math.sin(a),r,pick(colors),r*0.72);
        }
    }
    function cable(x, y, end, drop, count) {
        let last = [x,y];
        for (let i=1;i<=count;i++) {
            const t = i/count, u=x+(end-x)*t, v=y+drop*4*t*(1-t);
            path('#20192a',[...last,u,v],1.4);
            box(u-1,v,2,6,'#191b28');
            glow(u,v+7,13);
            dot(u,v+7,1.85,'#fffbc6',2.6);
            last=[u,v];
        }
    }
    function grain() {
        for (let i=0;i<width*height*0.3;i++) {
            box(random()*width,random()*height,0.8,0.8,random()<0.5?'#fffac91c':'#210e231a');
        }
    }
    return { c, random, pick, gradient, box, dot, glow, path, leaves, cable, grain };
}

const ink = '#121928';
const foliage = ['#103336','#254639','#35604b','#101f28','#892f34','#df6451'];

// A street facade in local coordinates, with the pavement at y=0.
function terrace(p, color, trim, variant) {
    const {box, dot, gradient, glow, path, random, leaves, pick} = p;
    box(0,-210,176,210,gradient(-210,210,color,ink));
    for(let row=0;row<2;row++) {
        const y=-200+row*52;
        for(let x=12;x<170;x+=39) {
            box(x-2,y-2,25,36,'#0f1426a8');
            box(x,y,21,31,pick(['#422e40','#253346','#ef8954','#c45c45']));
            box(x+9,y,2,31,ink);
            box(x,y+9,21,2,ink);
            box(x-4,y+32,30,3,'#cf7659');
        }
        for(let x=0;x<176;x+=5) box(x,y+23,1,15,ink);
        box(0,y+23,176,2,ink);
        box(0,y+37,176,5,ink);
        leaves(55+row*65,y+23,32,6,90,foliage);
    }
    box(0,-104,176,103,trim);
    box(0,-100,176,96,ink);
    for(let i=0;i<4;i++) {
        const x=7+i*42;
        box(x,-67,35,61,gradient(-67,61,'#b63f27','#ffb44a','#ffda77','#a43b23'));
        box(x+16,-67,2,61,'#48232a');
        box(x,-49,35,2,'#48232a');
        for(let j=0;j<10;j++) box(x+random()*32,-16,2,-random()*9,'#52212ac4');
        box(x,-16,35,10,'#401a27');
        dot(x+9,-44,4,'#fff8ac',5);
        glow(x+9,-44,19);
        box(x+9,-63,1,15,ink);
        if (i !== 2) {
            dot(x+19,-29,4,ink);
            dot(x+19,-18,7,ink,9);
            box(x,-22,35,2,ink);
        }
        box(x-5,-69,2,67,trim);
    }
    for(let i=0;i<16;i++) {
        const x=i*11, stripe=i%2 ? trim : color;
        path(stripe,[x,-87,x+11,-87,x+16,-68,x+5,-68]);
        box(x+5,-68,11,4,stripe);
        dot(x+10.5,-64,5.5,stripe,3);
    }
    box(0,-69,181,1,'#ffcf87');
    for(let x=12;x<174;x+=22) {
        dot(x,-94,1,'#ffdc8a');
        glow(x,-94,6);
    }
    for(const x of [4,170]) {
        box(x-6,-16,13,16,'#793c30');
        leaves(x,-23,11,15,70,foliage);
    }
    for(const x of variant===1?[27,128]:[44,138]) {
        box(x-13,-17,26,2,'#ffce75');
        box(x-1,-15,2,15,ink);
        for(const k of [-18,12]) {
            box(x+k,-20,2,20,ink);
            box(x+k,-10,8,2,ink);
            box(x+k+7,-10,1,10,ink);
        }
        dot(x,-20,2,'#fffcbd',3);
        glow(x,-20,9);
    }
}

const colors = [['#a33e37','#f9b56b'],['#137071','#86cec0'],['#543658','#ed8662']];

export function paintCity(canvas) {
    const p=studio(canvas,960,460,228);
    const {c, box, dot, gradient, random, glow, pick, path, leaves, cable, grain}=p;
    box(0,0,960,460,gradient(0,258,'#283659','#855276','#e3796f','#ffae68','#ffdf88'));
    glow(506,185,240,'#ffbb52');
    for(let i=0;i<65;i++) {
        const x=random()*960, y=random()*160;
        dot(x,y,random()*75+9,pick(['#ffb17139','#fec4863d','#ff835341']),random()*4);
        dot(random()*960,random()*85,random()*1.1,'#fff2bd');
    }
    glow(506,184,98,'#ffdf72');
    dot(506,184,40,'#fff4b0');
    for(let i=0;i<3;i++) {
        const x=411+i*19,y=117+Math.sin(i*4)*10;
        path('#4a3243',[x-7,y-3,x-3,y-3,x,y,x+4,y-5,x+9,y-6,x+4,y-3,x,y+2]);
    }
    for(let layer=0;layer<3;layer++) {
        for(let x=-10;x<960;) {
            const w=11+random()*26;
            const y=200+layer*26-random()*40+Math.sin(x/60+layer)*10;
            const wall=pick([['#cc6460','#df7962'],['#934459','#ab5055'],['#512f47','#643850']][layer]);
            box(x,y,w,300-y,wall);
            box(x+w-3,y,3,300-y,'#ffae654d');
            box(x+5,y-7,4,7,wall);
            path(wall,[x-2,y,x+w/2,y-8,x+w+2,y]);
            for(let u=x+4;u<x+w-3;u+=6) for(let v=y+5;v<277;v+=10)
                box(u,v,2,4,random()<0.25?'#ffe798':'#20153450');
            x+=w;
        }
    }
    // Bell tower, cupola and a low arched bridge.
    for(const [x,y,r] of [[341,151,24],[600,191,16],[662,128,15]]) {
        dot(x,y,r,'#62334c',r*1.4);
        box(x-r,y,r*2,269-y,'#62334c');
        box(x-r-3,y,2*r+6,4,'#3a253d');
        box(x-1,y-r*1.4-18,2,22,ink);
        dot(x,y-r*1.4-5,3,ink);
        for(let u=x-r+4;u<x+r;u+=8) box(u,y+9,4,15,'#ffb15c');
        box(x+r-3,y,3,80,'#f59556');
    }
    box(0,270,960,190,gradient(270,190,'#fc9465','#85455b','#2a3047',ink));
    for(let i=0;i<1400;i++) {
        const y=270+random()*190,x=random()*960;
        box(x,y,random()*(y-230)/5,random()*2,Math.abs(x-502)<random()*110 ? '#ffdc798c' : pick(['#301e435c','#fc915846','#ffbc6040']));
    }
    box(270,256,430,12,'#35223a');
    for(let x=280;x<700;x+=84) {
        c.beginPath();
        c.arc(x+42,292,40,Math.PI,Math.PI*2);
        c.strokeStyle='#35223a';
        c.lineWidth=12;
        c.stroke();
        box(x-4,264,8,28,'#35223a');
        glow(x,253,12);
        dot(x,253,2,'#fff9a8');
    }
    glow(506,207,118,'#ff953e');
    // Foreshortened arcades receding along the canal.
    for(let side=0;side<2;side++) {
        c.save();
        if(side) { c.translate(960,0); c.scale(-1,1); }
        path('#181c2d',[0,265,393,279,263,460,0,460]);
        for(let i=0;i<5;i++) {
            const s=[0.29,0.46,0.7,1.04,1.65][i];
            c.save();
            c.translate(403-s*263,245+s*128);
            c.transform(s, -s*0.31,0,s,0,0);
            terrace(p,...colors[(i+side)%3],side);
            for(let j=0;j<160;j++) box(random()*174,random()*28,random()*9,1,'#e47d5540');
            c.restore();
        }
        for(let i=0;i<6;i++) {
            const s=0.4+i*0.18,x=392-108*s,y=240+147*s;
            box(x,y,4*s,-99*s,ink);
            box(x-5*s,y-103*s,14*s,19*s,ink);
            path(ink,[x-9*s,y-103*s,x,y-115*s,x+12*s,y-103*s]);
            box(x-3*s,y-101*s,10*s,15*s,'#fff699');
            glow(x,y-94*s,30*s);
            leaves(x-23,y,36,14,100,foliage);
        }
        for(let i=0;i<12;i++) leaves(random()*211,random()*83,68,42,80,['#0d202e','#152b36','#2b3843','#542d42']);
        c.restore();
    }
    cable(0,0,960,74,36);
    grain();
}

// Miniature prints for the three lanes and the selected memory.
export function paintPrint(canvas, variant) {
    const p=studio(canvas,360,144,323+variant);
    const {c,box,gradient,dot,glow,leaves,cable,grain,random}=p;
    box(0,0,360,144,gradient(0,115,['#584466','#245571','#713956'][variant],'#fc9365','#ffc779'));
    const sun = variant === 1 ? 84 : 268;
    dot(sun,52,23,'#fff0ac');
    glow(sun,52,48);
    for(let i=0;i<48;i++) {
        const x=random()*360,y=50+random()*52;
        box(x,y,19,120,'#54344a');
        box(x+3,y+6,2,4,'#ffe68e');
    }
    box(0,110,360,35,gradient(110,34,'#984850',ink));
    c.save();
    if (variant===1) {
        c.translate(147,107);
        c.transform(1.15,0.16,0,1,0,0);
    } else if (variant===2) {
        c.translate(110,114);
        c.scale(0.8,0.8);
    } else {
        c.translate(30,134);
        c.transform(1.1,-0.12,0,1,0,0);
    }
    terrace(p,...colors[variant],variant);
    c.restore();
    for(let i=0;i<250;i++) box(random()*360,112+random()*32,random()*12,1,'#ffb25b44');
    for(const x of [0,347]) {
        box(x,0,7,144,ink);
        leaves(x,20,64,37,280,foliage);
        leaves(x,126,44,28,170,foliage);
    }
    if (variant===1) {
        cable(0,0,180,30,10);
        for (const x of [60,89,118]) {
            box(x,0,1,60,ink);
            glow(x,58,33,'#ff6537');
            dot(x,58,10,'#f95734',16);
            for(let i=-10;i<=10;i+=5) box(x-8,58+i,16,1,'#ffbf62');
            box(x-4,41,8,3,ink);
            box(x-4,73,8,3,ink);
        }
    } else if (variant===2) {
        for(const x of [0,120,240]) {
            p.path(ink,[x,0,x,100,x+12,48,x+35,17,x+60,8,x+85,17,x+108,48,x+120,100,x+120,0]);
            box(x,44,9,100,ink);
            leaves(x,119,37,20,140,foliage);
        }
        cable(0,0,360,32,20);
    } else {
        cable(140,0,360,29,13);
    }
    grain();
}
