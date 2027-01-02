/* Dingers: the people in the seats. From far away the crowd is painted on the stands by engine.js; whenever a camera gets close
   enough to tell, real three-dimensional fans take over seat by seat: the same shirts, caps and empty chairs, but sitting,
   leaning, following the ball with their eyes, clapping together, leaping up with their arms out.
   Pictures only: nothing here knows about pitches, swings or scores. Never drawn in the batting view. */
(function (root) {
  "use strict";
  const { V, G, lathe, sphere, box, xform, M, segment, NOISE, compile, Renderer } = root.DGL, RP = Renderer.prototype;
  const ROWS = 14, SEATS = 18;
  const VS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aQ; layout(location=3) in vec3 aK;
  layout(location=4) in vec3 iP; layout(location=5) in vec3 iD; layout(location=6) in vec2 iS;
  uniform mat4 uVP; uniform vec3 uCam, uTA, uTB, uOpp, uLook, uReach; uniform vec2 uFan; uniform float uTime, uExcite, uAttendance, uTense, uSad, uBeat, uVisit, uSince, uHeld; uniform vec3 uFrom;
  out vec3 vW, vN, vC, vS2; out vec3 vE; out float vL; out vec4 vH; out vec2 vA; // vH: where on the head, and his mood; vA: how far down the arm, and where the sleeve ends
  ${NOISE}
  float popFlash(vec2 c, float lit, float per){ float P=per*(.6+.8*h21(c+4.1)), t=uTime/P+h21(c*1.71+.3), n=floor(t), s=fract(t)*P;
    if(h21(c*.93+n*vec2(1.7,3.3))>lit*P/.12) return 0.; return s<.035?1.:exp(-(s-.035)*30.); }
  void main(){
    float dist=length(iP-uCam), k=smoothstep(uFan.y,uFan.y*1.55,uFan.x/dist); int part=int(aK.x+.5); vE=vec3(0.); vH=vec4(0.,0.,0.,-9.); vA=vec2(0.,9.); vS2=vec3(0.);
    bool extra=iS.y<0., mate=iS.y<-1.5, vendor=extra&&!mate; vec2 c=extra?vec2(iS.x+.5,777.):iS; float row=c.y, rf=extra?.1:clamp(row/40.,0.,1.), rm=mod(row,14.);
    // the same dice as the painted crowd, so a fan keeps the same shirt when the picture changes over
    float h=h21(c), h2=h21(c+7.3), h3=h21(c+19.1), h4=h21(c+29.7), h5=h21(c+43.3), h6=h21(c+61.9);
    float occ=min(1.,mix(.93,.72,rf)*uAttendance), pocket=smoothstep(.45,.8,vn((c+.5)*vec2(.045,.12)+3.));
    vL=mate?.8:vendor?1.1:mix(1.3,.68,pow(rf,.7))*mix(.61,1.,smoothstep(14.,8.5,rm))*(1.+uExcite*.18);
    vec3 f=vec3(iD.x,0.,iD.y), r=vec3(f.z,0.,-f.x); // facing the field, and his left
    bool here=extra||h<=occ, home=iS.x<100.;
    if(k<= (extra?.01:.12+.68*h21(c+91.))||(part>0&&!here)||(part==0&&extra)){ gl_Position=vec4(2.,2.,2.,1.); vW=iP; vN=f; vC=vec3(0.); return; }
    // whose side he is on: the visitors' dugout and the few who travelled go up when the home seats go quiet (uVisit<0: nothing settled)
    bool away=mate?!home:!vendor&&fanSide(c,vec3(0.),vec3(1.)).x>.5;
    float ex=away?(uVisit<0.?(mate?0.:uExcite):uVisit):uExcite, sad=away?0.:uSad;
    // nobody sees it at the same moment: it starts nearest the ball and each of them is a beat quicker or slower
    float late=(mate?0.:.0011*length(iP.xz-uFrom.xz))+.5*h5; ex=mix(away?min(uHeld,uExcite):uHeld,ex,smoothstep(late,late+.34,uSince)); sad*=smoothstep(late,late+.5,uSince);
    float wv=extra?0.:exp(-pow(mod((c.x+.5)*.018+row*.004-uTime*.28,7.)-3.5,2.)*2.2)*step(h4,.65)*(1.-sad);
    // Nearby seats react together, with individual variation inside each group.
    // A cheer travels around the bowl in sections, with a smaller delay up the rows.
    float front=.5+.5*cos(c.x*.023+row*.11-uTime*4.2);
    if(!extra) ex*=mix(.73+.27*front,1.,1.-smoothstep(.23,.84,ex));
    float threshold=.34*h2+.21*pocket;
    float keen=smoothstep(threshold,threshold+.25,ex), tense=uTense*step(h2,.72)*(1.-sad);
    float near=uReach.y>-900.?smoothstep(15.,5.,length(iP-uReach)):0.;
    float stand=extra?1.:clamp(max(max(keen,wv),max(tense*smoothstep(h5*.6,h5*.6+.4,uTense),near)),0.,1.); stand=stand*stand*(3.-2.*stand);
    float hop=vendor?0.:keen*step(.35,h6)*abs(sin(uTime*(5.2+h3*1.6)+h*20.))*.34*smoothstep(.45,1.,ex);
    // the few who made the trip sit together and jump together: they came for this
    float trip=away&&!mate&&uVisit>0.?smoothstep(.4,.8,ex):0., chant=abs(sin(uTime*6.1+floor(c.x/5.)*.35)); hop=mix(hop,chant*.4,trip*step(.18,h6)); if(mate) hop*=.35; // there's a roof over the bench
    float sway=sin(uTime*(.6+h3*.9)+h*40.)*(.03+.05*stand), kid=mate?.97+.05*h6:!extra&&h5>.9?.76:.94+.12*h6;
    // Brief, staggered leans in the quiet gaps between big plays.
    float leanIn=smoothstep(.72,.99,sin(uTime*(.73+.55*h5)+h6*42.))*(1.-keen);
    vec3 p=mix(aP,aQ,stand), n=aN;
    // arms: a shoulder and an elbow. x = across, y = how far down the arm, z = through
    float armIt=0.;
    if(part==5||part==7){
      float s=aK.z, t=aK.y, up=max(max(keen*step(.3,h3),wv),near), cl=max(tense,keen*step(h3,.3))*(1.-near);
      float beat=.5+.5*cos(uBeat*6.28318+(h5-.5)*1.65+.37*sin(h6*12.+uTime*1.7)), wave=sin(uTime*(6.+h4*3.)+h*30.+s);
      // Pockets of fans pump a fist together at the peak of a rally.
      float pump=extra||s<0.||h4>.86?0.:smoothstep(.55,.95,ex)*step(.58,pocket)*(1.-near)*(1.-sad);
      vec3 A=vec3(.62+.12*h5,1.32+.2*h6,-.12);                                   // resting in the lap
      if(h6>.72&&s>0.) A=vec3(.95,2.35,.02);                                     // a drink, or a scorecard
      if(h4>.93&&s<0.) A=vec3(1.05,2.35,-.1);                                    // filming it on a phone
      if(vendor) A=s<0.?vec3(2.75,2.95,.16):vec3(.35+.2*sin(uTime*2.4),.5,.1);
      if(mate) A=vec3(.62+.1*h6,1.42,-.05); // forearms on the rail
      A=mix(A,vec3(.95,1.75,-.05-.42*beat),cl); A=mix(A,vec3(2.55+.18*wave,2.85+.25*wave,.28),up); A=mix(A,vec3(2.3,4.35,-.34),sad*step(h3,.4)*(vendor?0.:1.));
      A=mix(A,vec3(1.7+.85*beat,2.75+.38*beat,.17),pump);
      A=mix(A,vec3(2.1+.6*chant,2.7+.3*chant,.2),trip*step(h4,.78)*step(.25,h3)); // both fists, on the same beat as the people either side
      // A bad turn isn't one pose. Some hold their heads; some put a chin in their hands, some fold their arms.
      float glum=extra?0.:sad*(1.-keen);
      if(h3>.4&&h3<.62) A=mix(A,vec3(1.02,2.62,-.3),glum);
      else if(h3>=.62&&h3<.84) A=mix(A,vec3(.42,1.5+.05*sin(uTime*.9+h*20.),-.78),glum);
      if(mate && s>0. && h4>.57) {
        // One hand comes off the rail to point toward the action.
        A=mix(A,vec3(1.44,1.76,.12),leanIn*(1.-sad));
      }
      if(mate){ // both benches: theirs gets up for theirs
        // Reserves nearest the action pump a fist first, others clap on their own beat.
        float cheer=smoothstep(.38+.22*h6,.94,ex)*(1.-sad);
        float clap=.5+.5*cos(uTime*(12.+h5*3.)+h*13.);
        vec3 salute=h4<.48 ? vec3(1.54,2.21,-.15-.19*clap)
          : s>0. ? vec3(2.17+.64*clap,2.78,.11) : vec3(.82,1.45,-.05);
        A=mix(A,salute,cheer);
      }
      float a=t<.95?A.x:A.y; vec3 du=vec3(s*sin(A.z),-cos(A.x),sin(A.x)), df=vec3(s*sin(A.z*.6-.18*(1.-up)),-cos(A.y),sin(A.y));
      vec3 sh=mix(vec3(s*.66,2.86,-.22),vec3(s*.66,4.02,-.02),stand);
      vec3 ctr=sh+du*min(t,.95)+df*max(t-.95,0.); vec2 q=vec2(cos(a),sin(a));
      bool phone_=h4>.93&&!extra, foam_=h4>.86&&!phone_&&!extra; vec3 off=part==7?(phone_&&!vendor?vec3(aP.x*.42,aP.y*.45+.02,aP.z):vendor?vec3(aP.x*2.6,aP.z*6.,aP.y*1.3-.5):foam_?vec3(aP.x*1.25,aP.y*1.15,aP.z*2.4):aP):vec3(aP.x,0.,aP.z); off=vec3(off.x,off.y*q.x*-1.+off.z*q.y,off.y*q.y+off.z*q.x); n=vec3(aN.x,aN.y*-q.x+aN.z*q.y,aN.y*q.y+aN.z*q.x);
      p=ctr+off; armIt=t;
    }
    if(part==4) n=normalize(mix(aN,vec3((p.x-sign(p.x)*.3)*4.,.05,(p.z-.04)*4.),stand));
    if(part==2&&aP.y>3.1) vH=vec4((aP-vec3(0.,3.72,-.14))/vec3(.44,.53,.47),clamp(max(keen,near)*(.3+.75*h6)+.3*tense-sad,-1.,1.));
    if(part==2||part==3){ // the head turns to follow the ball
      vec3 to=uLook-(iP+vec3(0.,3.6,0.)); vec2 l=vec2(dot(to,r),dot(to,f)); float yaw=clamp(atan(l.x,max(l.y,.01)),-1.15,1.15)*step(h6,.86)+(h5-.5)*.35+sway;
      float nod=clamp(to.y/max(length(l),1.),-.5,.8)*.6-sad*.35*step(h3,.6), cy=cos(yaw), sy=sin(yaw), pv=mix(3.05,4.22,stand); vec3 q=p-vec3(0.,pv,-.16);
      float cn=cos(nod), sn=sin(nod); q=vec3(q.x,q.y*cn+q.z*sn,-q.y*sn+q.z*cn); vec3 m=vec3(n.x,n.y*cn+n.z*sn,-n.y*sn+n.z*cn);
      q=vec3(q.x*cy+q.z*sy,q.y,-q.x*sy+q.z*cy); n=vec3(m.x*cy+m.z*sy,m.y,-m.x*sy+m.z*cy); p=q+vec3(0.,pv,-.16); }
    if(!vendor && part!=0) p.z+=.065*max(p.y-1.3,0.)*leanIn;
    if(!extra && part!=0 && part!=4 && h3>.4 && h3<.62) p.z+=.2*max(p.y-1.3,0.)*sad*(1.-stand); // chin in hands: bent forward over the knees
    if(part>0){ float lean=(part==4?0.:1.)*(sway+.24*tense*(1.-stand)*(extra?0.:1.)+(1.-stand)*(h5-.45)*.2); p.z+=lean*(p.y-1.2)*.35; p.x+=(part==4?0.:1.)*sway*(p.y-1.2)*.4; p.y+=hop; p*=kid;
      if(vendor&&part==4){ p.z+=sin(uTime*5.+(p.x>0.?0.:3.1416))*.4*(1.6-p.y)*step(p.y,1.6); } }
    // colours
    vec3 col=vec3(.03);
    float pA=fanClub(pocket);
    vec3 shirt=fanShirt(c,pocket,fanSide(c,uTA,uOpp),uTB); if(vendor) shirt=vec3(.86,.62,.05); vec3 club=home?uTA:uOpp; if(mate) shirt=home?vec3(.66,.65,.62):vec3(.34,.35,.37);
    vec3 skin=fanSkin(c)*.88, hair=h4<.45?uTA*.8:h4<.7?vec3(.035,.025,.02):h4<.85?vec3(.2,.11,.05):uTB*.7;
    bool cap=h3>.62||extra; if(mate) hair=club*1.1+.01; if(!cap) hair=h4<.5?vec3(.03,.022,.018):h4<.75?vec3(.12,.06,.03):h4<.9?vec3(.36,.22,.09):vec3(.3,.29,.28);
    if(part==1 && !extra && h2<pA && h5>.62){
      // Collar piping and a contrasting pair of shoulder stripes on replica jerseys.
      float band=abs(aP.y-2.75);
      if((aP.y>3.01 && aP.y<3.13) || (abs(aP.x)>.46 && abs(band-.09)<.043))
        shirt=mix(shirt,uTB,.76);
    }
    if(part==0){ col=mix(vec3(.018,.025,.05),uTA*.26,.38)*(.9+.3*h3)*1.5; }
    else if(part==1){ col=shirt; if(h4>.8&&!mate&&abs(aP.x)<.13&&aN.z>.3) col*=.5; else if(mate){ vH=vec4(-aP.x,aP.y-2.36,aN.z,-20.-floor(11.+h2*77.)); vS2=club; if(abs(aP.y-2.3)<.17&&abs(aP.x)<.44&&aN.z>.35) col=club; } else if(h2<pA&&h6>.5&&abs(aP.y-2.2)<.24&&abs(aP.x)<.42&&aN.z>.35) col=uTB*1.1+.05; } // open jackets; a stripe of lettering
    else if(part==2) {
      col=skin;
      // Carry individual features with the face as it turns.
      vS2=vec3(h3,h4,h5);
    }
    else if(part==3){ col=hair;
      if(cap && !extra && aK.y>.5 && aK.y<1.5 && h2>.58) col=mix(hair,uTB,.85);
      if(aK.y>1.5&&cap) col=h5<.5?vec3(.03,.022,.018):h5<.8?vec3(.12,.06,.03):vec3(.34,.2,.08);
      if(aK.y>1.5&&(h6>.42||cap&&h6>.25)) p=vec3(0.,mix(3.65,4.8,stand),-.2); // long hair down the back, on some
      if(aK.y>.5&&aK.y<1.5&&!cap){ p=mix(p,vec3(0.,mix(3.65,4.8,stand)*kid,-.1),1.); } }
    else if(part==4&&mate) col=shirt;
    else if(part==4) col=h5<.6?vec3(.05,.07,.13):vec3(.16,.13,.09);
    else if(part==5) { col=shirt; vS2=skin; vA=vec2(armIt,mix(.55,1.75,step(.55,h5))); if(mate&&armIt>.62){ col=club; vA=vec2(armIt,1.75); } }
    else { // something in the right hand: a phone, a rally towel or a big foam hand
      bool phone=h4>.93, foam=h4>.86&&!phone, towel=h4<.16;
      if(mate) p=vec3(0.,1.6,0.); else if(vendor){ col=aN.y>.5?vec3(.8,.75,.7):vec3(.5,.05,.05); }
      else if(phone){ col=vec3(.02); if(aN.z>.4) vE=vec3(.35,.5,.75)*.5; vE+=vec3(1.,.97,.92)*3.*popFlash(c,.004+ex*.05,3.); }
      else if(stand<.4) p=vec3(0.,1.6,0.); else if(towel) col=vec3(.82,.81,.78)*(.8+.2*sin(aP.y*9.)); else if(foam) col=uTB*1.2+.04; else p=vec3(0.,1.6,0.); }
    vec3 w=iP+(r*p.x+vec3(0.,p.y,0.)+f*p.z)*iD.z; vW=w; vN=r*n.x+vec3(0.,n.y,0.)+f*n.z; float ao=mix(.42,1.,smoothstep(.2,2.6,p.y)); vC=col*ao*(part==2?1.15:1.); vS2*=ao;
    gl_Position=uVP*vec4(w,1.); }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vW, vN, vC, vE, vS2; in float vL; in vec4 vH; in vec2 vA; out vec4 o;
  uniform vec3 uCam, uL1D, uL1C, uL2D, uL2C, uSky, uGnd, uFog; uniform vec4 uFx; uniform float uFogD, uOut, uExcite;
  // a block numeral, on the back of a reserve's shirt. q: across -1..1, up -1..1
  float bar(vec2 q, vec2 c, vec2 s, float a){ vec2 d=abs(q-c)-s; return 1.-smoothstep(-a,a,max(d.x,d.y)); }
  float numeral(vec2 q, float n, float a){ int m=int[10](119,36,93,109,46,107,123,37,127,111)[int(n+.5)]; float w=.24, v=0.; // which of the seven strokes
    if((m&1)!=0) v=max(v,bar(q,vec2(0.,1.-w*.6),vec2(.75,w*.6),a)); if((m&2)!=0) v=max(v,bar(q,vec2(-.75+w,.5),vec2(w,.5),a)); if((m&4)!=0) v=max(v,bar(q,vec2(.75-w,.5),vec2(w,.5),a));
    if((m&8)!=0) v=max(v,bar(q,vec2(0.),vec2(.75,w*.6),a)); if((m&16)!=0) v=max(v,bar(q,vec2(-.75+w,-.5),vec2(w,.5),a)); if((m&32)!=0) v=max(v,bar(q,vec2(.75-w,-.5),vec2(w,.5),a));
    if((m&64)!=0) v=max(v,bar(q,vec2(0.,-1.+w*.6),vec2(.75,w*.6),a)); return v; }
  void main(){ vec3 N=normalize(vN), Vd=normalize(uCam-vW); vec3 skinC=vC; if(vA.x>vA.y) skinC=vS2;
    if(vH.w>-5.&&vH.z>.2){ // a simple face, only as sharp as it is big: eyes, brows, and a mouth that opens to shout
      float m=vH.w, aa=max(fwidth(vH.x),.02), sh=1.-smoothstep(.1,.3,aa); vec2 q=vec2(abs(vH.x),vH.y); float mo=max(m,0.);
      // Some spectators grin, others shout. Keep the eyes and lips legible at small sizes.
      float voice=smoothstep(.24,.77,vS2.y), squint=mo*(1.-voice);
      vec2 eyePos=q-vec2(.355,.09);
      float eye=1.-smoothstep(1.-aa*6.,1.+aa*6.,length(eyePos/vec2(.072,.088-.024*squint)));
      float wh=1.-smoothstep(1.-aa*5.,1.+aa*5.,length(eyePos/vec2(.14,.078-.018*squint)));
      float brow=(1.-smoothstep(.02,.05+aa,abs(q.y-(.285+.04*mo-.25*eyePos.x*eyePos.x))))*(1.-smoothstep(.14,.2+aa,abs(eyePos.x)));
      float curve=.42*clamp(m+.25,-1.,1.)+.55*squint;
      vec2 mq=vec2(vH.x,vH.y+.42-curve*vH.x*vH.x);
      float lip=1.-smoothstep(1.-aa*5.,1.+aa*5.,length(mq/vec2(.25+.065*squint,.039+mo*(.032+.11*voice))));
      skinC=mix(skinC,vec3(.5),wh*sh*.64);
      skinC=mix(skinC,vec3(.015,.012,.012),max(eye,brow*.7)*sh);
      vec3 mouth=mix(vC*vec3(.55,.3,.3),vec3(.05,.008,.008),mo);
      mouth=mix(mouth,vec3(.64,.58,.53),mo*.78*smoothstep(-.015,.045,mq.y));
      skinC=mix(skinC,mouth,lip*sh);
      if(vS2.x<.62 && vS2.y>.72){
        float beard=smoothstep(.35,.68,-q.y+.48*q.x)*(1.-lip);
        skinC*=1.-.48*beard*sh;
      }
      if(vS2.z>.83){
        // Thin frames, bridged over the nose. Fade them out with distance.
        float lens=length((q-vec2(.355,.09))/vec2(.255,.19));
        float frame=1.-smoothstep(.07,.12+aa*4.,abs(lens-1.));
        float bridge=(1.-smoothstep(.105,.16,q.x))*(1.-smoothstep(.018,.038+aa,abs(q.y-.09)));
        skinC=mix(skinC,vec3(.023,.027,.04),.87*sh*max(frame,bridge));
      }
      skinC*=1.-.14*smoothstep(.2,.0,length((vH.xy-vec2(0.,-.13))/vec2(1.,.6)))*sh; }
    if(vH.w<-15.&&vH.z<-.2){ float no=floor(-vH.w-19.5), a=max(fwidth(vH.x)*3.,.03); vec2 q=vec2(vH.x/.19,vH.y/.36);
      skinC=mix(skinC,vS2,max(numeral(q+vec2(.95,0.),floor(no/10.),a),numeral(q-vec2(.95,0.),mod(no,10.),a))); }
    vec3 base=skinC*vL*.8;
    float d1=max((dot(N,-uL1D)+.25)/1.25,0.), d2=max((dot(N,-uL2D)+.25)/1.25,0.);
    vec3 c=base*(mix(uGnd,uSky,N.y*.5+.5)+vec3(.035,.03,.023)*uExcite+uL1C*d1*.62+uL2C*d2*.7);
    c+=uL2C*vL*pow(1.-max(dot(N,Vd),0.),3.)*.05*max(N.y+.4,0.); // the far lights catch hair and shoulders
    c+=base*uFx.rgb*(.45+.55*max(N.y,0.)); c+=vE;
    float dist=length(vW-uCam); c=mix(c,uFog,1.-exp(-pow(dist*uFogD,1.6)));
    o=vec4(c*uOut,dist/(dist+60.)); }`;

  // one fan and his chair, at three levels of detail. p: sitting, q: standing, k: [part, along the arm, side]
  function person(hi) {
    const o = { p: [], n: [], q: [], k: [], i: [] };
    const put = (g, part, stand, t = 0, side = 0) => { const b = o.p.length / 3;
      for (let j = 0; j < g.p.length; j += 3) { const v = [g.p[j], g.p[j + 1], g.p[j + 2]]; o.p.push(...v); o.n.push(g.n[j], g.n[j + 1], g.n[j + 2]); o.q.push(...(stand ? stand(v) : v)); o.k.push(part, typeof t === "function" ? t(v) : t, side); }
      for (const i of g.i) o.i.push(i + b); };
    const seg = [5, 8, 14][hi], ring = [4, 6, 9][hi], up = (v) => [v[0], v[1] + 1.17, v[2] + 0.2];
    const at = (g, p, s) => xform(g, M.trs(p, 0, s));
    // chair: a back, a seat and (close up) arms
    put(at(box(1, 1, 1), [0, 2.02, -0.72], [1.5, 1.5, 0.1]), 0); put(at(box(1, 1, 1), [0, 1.2, -0.3], [1.45, 0.12, 0.85]), 0);
    if (hi === 2) for (const s of [-1, 1]) { put(at(box(1, 1, 1), [s * 0.86, 1.75, -0.35], [0.12, 0.1, 0.95]), 0); put(at(box(1, 1, 1), [s * 0.86, 0.9, -0.5], [0.1, 1.7, 0.2]), 0); }
    // body: hips to collar, wide at the shoulders and flat front to back
    put(at(lathe([[0.01, 1.2], [0.5, 1.22], [0.54, 1.5], [0.53, 1.9], [0.62, 2.45], [0.66, 2.8], [0.5, 3.04], [0.2, 3.16], [0.01, 3.2]].filter((_, i) => hi || i % 2 === 0), seg, { sz: 0.66 }), [0, 0, -0.25], 1), 1, up);
    if (hi) put(at(lathe([[0.17, 0], [0.16, 0.4]], seg), [0, 3, -0.2], 1), 2, up);
    // head, and the hair or cap over it (k.y = 1 is the bill, folded away on a bare head)
    put(at(sphere(1, seg, ring), [0, 3.72, -0.14], [0.44, 0.53, 0.47]), 2, up);
    put(at(sphere(1, seg, Math.max(4, ring)), [0, 3.9, -0.2], [0.475, 0.42, 0.5]), 3, up);
    if (hi) put(at(sphere(1, seg, 4), [0, 3.86, 0.28], [0.36, 0.045, 0.36]), 3, up, 1);
    if (hi === 2) { put(at(sphere(1, 6, 4), [0, 3.66, 0.33], [0.07, 0.1, 0.09]), 2, up); for (const s of [-1, 1]) put(at(sphere(1, 6, 4), [s * 0.44, 3.7, -0.16], [0.07, 0.13, 0.1]), 2, up); }
    if (hi) put(at(sphere(1, seg, ring), [0, 3.42, -0.4], [0.44, 0.62, 0.24]), 3, up, 2);
    // legs: thigh and shin, each knowing where it goes when he gets up
    const limb = (a, b, r0, r1, sa, sb, n) => { const g = lathe([[r0, 0], [r1, 1]], n), A = segment(a, b, 1), B = segment(sa, sb, 1), ga = xform(g, A), gb = xform(g, B), base = o.p.length / 3; put(ga, 4); for (let j = 0; j < gb.p.length; j++) o.q[base * 3 + j] = gb.p[j]; };
    if (hi) for (const s of [-1, 1]) { limb([s * 0.28, 1.42, -0.2], [s * 0.36, 1.5, 0.95], 0.25, 0.2, [s * 0.27, 2.5, -0.04], [s * 0.3, 1.35, 0.1], seg); limb([s * 0.36, 1.55, 0.92], [s * 0.36, 0.05, 0.85], 0.2, 0.13, [s * 0.3, 1.4, 0.1], [s * 0.32, 0.05, 0.02], seg); }
    // arms: rings along their length; the shader bends them
    for (const s of [-1, 1]) {
      const prof = hi === 2 ? [[0.02, -0.12], [0.17, -0.05], [0.18, 0.2], [0.155, 0.6], [0.14, 0.94], [0.125, 1.2], [0.1, 1.62], [0.12, 1.74], [0.135, 1.86], [0.12, 1.99], [0.02, 2.07]] : hi ? [[0.02, -0.1], [0.18, 0.05], [0.15, 0.9], [0.105, 1.62], [0.15, 1.8], [0.135, 1.97], [0.02, 2.06]] : [[0.16, 0], [0.12, 1], [0.105, 1.62], [0.15, 1.85], [0.001, 2.06]];
      const g = lathe(prof, [4, 5, 8][hi]), b = o.p.length / 3; put(g, 5, null, (v) => v[1], s); for (let j = b; j < o.p.length / 3; j++) { o.q[j * 3] = o.p[j * 3]; }
    }
    if (hi) put(at(box(1, 1, 1), [0, 0.42, 0.02], [0.46, 0.8, 0.07]), 7, null, 1.95, -1);
    return o;
  }

  RP.initCrowd = function () {
    const gl = this.gl; this.fanP = compile(gl, VS, FS); this.fanP.ready();
    this.fanLod = [0, 1, 2, 2].map((hi) => {
      const g = person(hi), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      [[g.p, 0], [g.n, 1], [g.q, 2], [g.k, 3]].forEach(([d, loc]) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); });
      const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      [[4, 3, 0], [5, 3, 12], [6, 2, 24]].forEach(([loc, n, at]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 32, at); gl.vertexAttribDivisor(loc, 1); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i), gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { vao, inst, n: g.i.length, count: 0, key: "" };
    });
  };
  // S.fans: { lists: [Float32Array x3], keys, size, from, look, tense, sad, beat, reach }
  RP.drawCrowd = function (S, vp) {
    const F = S.fans, gl = this.gl, L = S.light; if (!F || !F.on) return;
    if (!this.fanP) this.initCrowd();
    const p = this.fanP; gl.useProgram(p); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true); gl.frontFace(gl.CCW);
    gl.uniformMatrix4fv(p.u("uVP"), false, vp);
    for (const [k, v] of [["uCam", S.cam.eye], ["uTA", S.teamA], ["uTB", S.teamB], ["uOpp", F.opp || S.teamB], ["uL1D", L.dir], ["uL1C", L.col], ["uL2D", L.dir2], ["uL2C", L.col2], ["uSky", L.sky], ["uGnd", L.gnd], ["uFog", L.fog], ["uLook", F.look], ["uReach", F.reach || [0, -999, 0]], ["uFrom", F.at || [0, 0, 0]]]) gl.uniform3fv(p.u(k), v);
    gl.uniform4f(p.u("uFx"), ...(S.fx || [0, 0, 0]), 0);
    for (const [k, v] of [["uFogD", L.fogD], ["uOut", this.out], ["uExcite", S.excite || 0], ["uTime", S.time], ["uAttendance", S.attendance ?? 1], ["uTense", F.tense], ["uSad", F.sad], ["uVisit", F.visit ?? -1], ["uSince", F.since ?? 99], ["uHeld", F.held || 0], ["uBeat", F.beat]]) gl.uniform1f(p.u(k), v);
    gl.uniform2f(p.u("uFan"), F.size, F.from);
    this.fanLod.forEach((d, i) => {
      if (i < 3 && d.key !== F.keys[i]) { d.key = F.keys[i]; d.count = F.lists[i].length / 8; gl.bindBuffer(gl.ARRAY_BUFFER, d.inst); gl.bufferData(gl.ARRAY_BUFFER, F.lists[i], gl.DYNAMIC_DRAW); }
      if (i === 3 && F.extra) { d.count = F.extra.length / 8; gl.bindBuffer(gl.ARRAY_BUFFER, d.inst); gl.bufferData(gl.ARRAY_BUFFER, F.extra, gl.DYNAMIC_DRAW); }
      if (d.count) { gl.bindVertexArray(d.vao); gl.drawElementsInstanced(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0, d.count); }
    });
    gl.bindVertexArray(null);
  };

  /* ---------- who sits where ---------- */
  // a stand is a strip of paired points, front row and back row, with its seat numbers in u. Cut it into blocks of one section by half a deck
  function blocks(g, flip) {
    const n = g.p.length / 6, out = new Map(), pt = (k, end) => { const j = (k * 2 + end) * 3; return [g.p[j], g.p[j + 1], g.p[j + 2]]; };
    let k = 0; const rowsAt = (q) => g.u[(q * 2 + 1) * 2 + 1], last = g.u[(n - 1) * 4];
    for (let x = 0; x < Math.floor(last); x++) {
      const sx = x % SEATS; if (sx < 2) continue; // the stairs
      while (k < n - 2 && g.u[(k + 1) * 4] < x + 0.5) k++;
      const u0 = g.u[k * 4], u1 = g.u[(k + 1) * 4], f = Math.min(1, Math.max(0, (x + 0.5 - u0) / (u1 - u0 || 1)));
      const a = V.lerp(pt(k, 0), pt(k + 1, 0), f), b = V.lerp(pt(k, 1), pt(k + 1, 1), f), rows = rowsAt(k) + (rowsAt(k + 1) - rowsAt(k)) * f;
      const d = V.norm([a[0] - b[0], 0, a[2] - b[2]]), w0 = V.len(V.sub(pt(k + 1, 0), pt(k, 0))) / (u1 - u0 || 1), w1 = V.len(V.sub(pt(k + 1, 1), pt(k, 1))) / (u1 - u0 || 1), sec = Math.floor(x / SEATS);
      for (let y = 0; y < Math.floor(rows); y++) {
        const rm = y % ROWS; if (y >= 2 && rm < 2) continue; // a walkway
        if (sec % 2 === 0 && sx >= 5 && sx < 11 && rm >= 10.5 && y >= ROWS) continue; // a tunnel
        const t = (y + 0.5) / rows, p = V.lerp(a, b, t), sc = Math.min(1.06, Math.max(0.72, (w0 + (w1 - w0) * t) / 2.02)), key = sec * 100 + Math.floor(y / (ROWS / 2));
        let c = out.get(key); if (!c) out.set(key, (c = { d: [], lo: p.slice(), hi: p.slice() }));
        for (let q = 0; q < 3; q++) { c.lo[q] = Math.min(c.lo[q], p[q]); c.hi[q] = Math.max(c.hi[q], p[q]); }
        c.d.push(p[0], p[1], p[2], d[0], d[2], sc, x, y);
      }
    }
    void flip;
    return [...out.values()].map((c) => ({ data: new Float32Array(c.d), at: V.add(V.mul(V.add(c.lo, c.hi), 0.5), [0, 2, 0]), R: V.len(V.sub(c.hi, c.lo)) / 2 + 2, tris: 0 }));
  }
  let serial = 0;
  // pick the blocks this camera can see close enough to matter, nearest first, and stop at what a phone can draw
  function choose(stands, cam, H, aspect, o) {
    const focal = (H * 0.5) / Math.tan((cam.fov * Math.PI) / 360), size = focal * 3.3, f = V.norm(V.sub(cam.at, cam.eye)), wide = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(aspect * (1 + Math.abs((cam.shift || [0])[0])), 1 + Math.abs((cam.shift || [0, 0])[1])));
    const see = [];
    for (const it of stands) { if (it.hidden) continue; for (const b of (it.blocks ||= blocks(it.seats))) {
      const d = V.sub(b.at, cam.eye), L = V.len(d) || 0.01, near = Math.max(2, L - b.R);
      if (L > b.R && Math.acos(Math.max(-1, Math.min(1, V.dot(d, f) / L))) > wide + Math.asin(Math.min(1, b.R / L))) continue;
      const px = size / near; if (px > o.from) see.push({ b, px }); } }
    see.sort((a, b) => b.px - a.px);
    const pick = [[], [], []], cost = [130, 560, 1500]; let left = o.budget, from = o.from, key = 0;
    for (const s of see) {
      const q = s.px * (o.fine || 1); let hi = q > 150 ? 2 : q > 62 ? 1 : 0; const n = s.b.data.length / 8;
      while (hi && n * cost[hi] > left * (hi === 2 ? 0.45 : 0.6)) hi--;
      if (n * cost[hi] > left) { from = Math.max(from, s.px); break; } // out of room: from here back they stay painted
      left -= n * cost[hi]; pick[hi].push(s.b); s.b.id ||= ++serial; key = (key * 31 + s.b.id * 3 + hi) % 1e9;
    }
    const lists = key === o.last ? null : pick.map((l) => { const a = new Float32Array(l.reduce((t, b) => t + b.data.length, 0)); let q = 0; for (const b of l) { a.set(b.data, q); q += b.data.length; } return a; });
    return { size, from, key, lists };
  }
  root.DingersCrowd = { choose, blocks };
})(typeof self === "undefined" ? globalThis : self);
