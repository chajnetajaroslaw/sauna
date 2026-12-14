precision highp float;
varying vec3 P,N;
varying vec2 st;
varying vec4 id;
uniform vec3 eye,lampRGB;
uniform vec4 perfume,site,experience,weatherFX,aeroAbsorb,aeroOpts;
uniform sampler2D tracks,clearGlass,stainsYard,stainsRoom,fireRoom;
uniform vec4 detail,beerData,fireFX,scanFX;
uniform sampler2D stoneState;
uniform vec4 plume,ladleAim;
uniform vec4 room,heater,climate,clockData,options,sim,steamLayers,oil,airflow;
uniform sampler2D cedar,land,grain,beerTex,speakerTex,cigPackTex,matchTex;
#define T sim.x
#define FLAME sim.y
#define DAY climate.x
#define GOLD climate.y
#define LAMP options.x
#define W room.x
#define R room.y
#define S heater.xy
#define B heater.zw
float sat(float x){return clamp(x,0.,1.);}
float sq(vec2 v){return dot(v,v);}
float hash(vec2 p){return fract(sin(dot(mod(p,413.),vec2(41.7,289.1)))*4375.55);}
float noise(vec2 p){return texture2D(grain,p/256.).r;}
float fbm(vec2 p){return .52*noise(p)+.275*noise(p*2.08)+.14*noise(p*4.32)+.065*noise(p*9.38);}
// Integrate extinction and scattered light along the indoor part of a ray.
// The noise moves in room coordinates so the cloud stays put as you turn.
// Vomit (G) and blood (R) from the stain maps: pastel cartoon sick, dark red blood.
// In Radar/Sense mode (scanFX.x), stains light up with a crisp UV-thermal highlight.
vec3 stainTint(vec4 st,vec3 base,float f){
 float v=smoothstep(.05,.5,st.g),b=smoothstep(.05,.5,st.r);
 vec3 sick=mix(vec3(.60,.55,.31),vec3(.76,.66,.30),f)*(.8+.3*st.b);
 vec3 blood=mix(vec3(.28,.015,.015),vec3(.46,.03,.025),f);
 // Freshly wiped fibres catch a cool glint before the water evaporates.
 float damp=st.b*(1.-max(v,b));
 base=mix(base,base*.69+vec3(.06,.095,.105)*smoothstep(.35,.8,f),damp);
 base=mix(base,sick,v*.88);
 base=mix(base,blood,b*.9);
 if(scanFX.x>.01){
   float pulse=.72+.28*sin(T*6.5+f*8.);
   float vEdge=smoothstep(.02,.28,st.g);
   float bEdge=smoothstep(.02,.28,st.r);
   base=mix(base,vec3(.78,1.15,.18)*pulse,vEdge*scanFX.x*.85);
   base=mix(base,vec3(1.25,.14,.32)*pulse,bEdge*scanFX.x*.85);
 }
 return base;
}
vec3 saunaAir(vec3 surface){
 float upper=min(steamLayers.x,5.),mixed=min(steamLayers.y,5.);
 if(upper+mixed+sim.z<.006)return surface;
 vec3 path=P-eye;
 // Clip against all six walls so outdoor rays never collect indoor mist.
 vec3 inv=1./(path+vec3(.000001));
 vec3 lo=(vec3(-W,0.,R)-eye)*inv,hi=(vec3(W,2.65,2.)-eye)*inv;
 vec3 mn=min(lo,hi),mx=max(lo,hi);
 float enter=max(0.,max(mn.x,max(mn.y,mn.z)));
 float leave=min(1.,min(mx.x,min(mx.y,mx.z)));
 if(enter>=leave)return surface;
 vec3 origin=eye+path*enter;
 path*=leave-enter;
 float dist=length(path);
 float depth=0.,warmth=0.;
 float wind=T*(.06+.12*steamLayers.z);
 int steps=steamLayers.w<.5?2:(steamLayers.w<1.5?4:6);
 for(int i=0;i<6;i++){
   if(i>=steps)break;
   vec3 q=origin+path*((float(i)+.5)/float(steps));
   vec2 drift=q.xz*1.54+vec2(.73*q.y+wind,wind*.57-q.y);
   if(airflow.w>.001){
     float gust=airflow.w*exp(-.51*length(q-eye));
     drift+=gust*vec2(sin(q.y*3.+T*4.),cos(q.x*4.+T*3.));
   }
   if(experience.x>.5)drift.y+=1.6*exp(-.65*length(q.xz-vec2(site.x,R)))*sin(T*2.-q.z);
   float n=noise(drift)*.57+noise(drift.yx*2.14+vec2(-wind,q.y))*.29+noise(q.xy*5.2+drift+wind)*.14;
   float ceiling=smoothstep(1.48-.12*upper,2.55,q.y+.63*(n-.5));
   float density=(.017*sim.z+upper*(.021+.34*ceiling)+(.086*mixed+.06*mixed*mixed)*(.53+.33*q.y));
   float local=density*mix(.36,1.67,smoothstep(.15,.83,n));
   if(experience.x>.5)local*=1.-.74*exp(-.85*length(q.xz-vec2(site.x,R)))*(1.-smoothstep(.2,2.1,q.y));
   depth+=local;
   warmth+=local*(.7*FLAME/(.58+sq(q.xz-S)+pow(abs(q.y-.86),2.))+.38*LAMP*exp(-abs(W-abs(q.x))));
 }
 float opt=dist*depth/float(steps);
 // A narrow steam jet around the boiling centroid. Find the closest point
 // on the clipped indoor ray once, outside the room mist integration loop.
 if(plume.z>.001){
   float t=sat(dot(plume.xy-origin.xz,path.xz)/max(.0001,sq(path.xz)));
   vec3 jet=origin+t*path;
   float h=jet.y-1.05;
   float width=.022+.045*sat(h);
   opt+=.22*plume.z*exp(-sq(jet.xz-plume.xy)/width)*smoothstep(0.,.11,h)*(1.-smoothstep(.2,1.25,h))*sat(dist*3.);
 }
 vec3 haze=vec3(.44,.425,.413)+DAY*vec3(.14,.17,.22)+LAMP*(.068+lampRGB*.11);
 if(aeroOpts.x>.5){
   // Plausible colour: droplets scatter near-neutral, so oils only hint at a tint
   // and thick fog whitens (multiple scattering). Aerosols (smoke, tar) absorb.
   vec3 albedo=mix(vec3(1.),perfume.rgb,perfume.a);
   albedo/=dot(albedo,vec3(.3,.59,.11)); // hue only: the brightness of the fog stays as it was
   albedo=mix(albedo,vec3(1.),.4*smoothstep(.3,2.5,opt));
   haze*=albedo;
   if(steamLayers.w>1.5 && LAMP>.01){
     vec3 lightPos=vec3((W-.21)*sign(P.x),1.75,P.z>(1.96+R)*.5?1.46:R+.5);
     vec3 toLamp=lightPos-eye;
     float alignment=sat(dot(path,toLamp)/max(.001,dist*length(toLamp)));
     haze+=lampRGB*LAMP*.12*pow(alignment,6.)*sat(opt);
   }
   haze*=mix(vec3(1.),aeroAbsorb.rgb,.5*aeroAbsorb.a);
   haze+=vec3(.254,.108,.023)*min(1.4,warmth/max(.001,depth));
   surface*=mix(vec3(1.),aeroAbsorb.rgb,aeroAbsorb.a*(1.-exp(-opt*1.3)));
 }else{
   haze=mix(haze,haze*(.52+.76*perfume.rgb),perfume.a);
   haze+=vec3(.254,.108,.023)*min(1.4,warmth/max(.001,depth));
 }
 return mix(surface,haze,1.-exp(-opt));
}
vec3 exterior(vec3 ray){
 float angle=atan(ray.x,ray.z);
 vec2 uv=vec2(.5+(angle+.166)*1.48,.404+atan(ray.y,length(ray.xz))*3.19);
 // The seasonal photos have branches at their edges. Never fold or tile
 // them into the sky. Extend only the clear strip of distant hills.
 float rawX=uv.x;
 // Only the original forward sector can see the photographed cabin.
 // Beyond it, dissolve into a cabin-free distant ridge in direction space.
 float flank=smoothstep(.70,1.08,rawX)+1.-smoothstep(-.16,.135,rawX);
 if(rawX>.655)uv.x=.655+.149*(1.-exp(-6.71*(rawX-.655)));
 if(rawX<.14)uv.x=.14-.118*(1.-exp(8.47*(rawX-.14)));
 float ridge=fbm(vec2(angle*8.,9.2))-.5;
 uv.y+=flank*(.06*ridge+.01*sin(angle*11.))*smoothstep(.395,.55,uv.y);
 uv.x+=flank*.034*ridge;
 // Ray / lake plane intersection. Wind ripples in metres, independent of the window.
 float wave=0.,water=1.-smoothstep(.338,.426,uv.y);
 if(ray.y<-.001){
    vec2 hit=eye.xz+ray.xz*((-.42-eye.y)/ray.y);
    vec2 xz=hit*vec2(1.7,7.3);
    wave=fbm(xz+T*vec2(.57,.72))-.5;
    float fine=fbm(xz*.4-T*.47)-.5;
    uv.y+=water*(wave*.073+fine*.041);
    uv.x+=water*wave*.014;
 }
 float openSky=smoothstep(.79,1.21,uv.y);
 float openWater=1.-smoothstep(.0,.112,uv.y);
 float elevation=uv.y;
 if(uv.y>.79)uv.y=.79+.207*(1.-exp(-4.83*(uv.y-.79)));
 uv=clamp(uv,.002,.998);
 vec3 col=texture2D(land,uv).rgb;
 // Fade out near branches beyond the left edge instead of stretching them.
 float sideBlend=max(1.-smoothstep(.055,.145,rawX),smoothstep(.7,.93,rawX));
 vec2 farUv=vec2(.605+.064*sin(6.*angle)+.053*ridge,uv.y);
 col=mix(col,texture2D(land,farUv).rgb,sideBlend);
  float high=fbm(ray.xz*4.8/(.095+max(0.,ray.y))+vec2(.019*T,.004*T));
 col=mix(col,vec3(.39,.516,.74)+.21*high,openSky);
 col+=smoothstep(.59,.9,uv.y)*.14*(high-.46);
 col=mix(col,vec3(.27,.357,.45)+wave*.18,openWater);
 col+=water*wave*vec3(.14,.155,.19);
 float l=dot(col,vec3(.3,.55,.15));
 float cabin=(1.-sideBlend)*smoothstep(.15,.55,col.r-col.b)*(1.-smoothstep(.05,.103,length((uv-vec2(.19,.46))*vec2(1.7,1.))));
 float skyMask=smoothstep(.46,.79,l)*smoothstep(.51,.68,uv.y);
 vec3 night=vec3(.036,.103,.224)*l*1.62+vec3(.006,.014,.025)+cabin*vec3(.95,.57,.2);
 vec2 stars=ray.xz*147./(.3+max(0.,ray.y));
 float starMask=smoothstep(.04,.21,ray.y);
 night+=vec3(.063,.29,.26)*starMask*exp(-abs(ray.y-.42-.11*sin(ray.x*8.+T*.09))*9.)*fbm(ray.xz*22.+T*.08);
 night+=smoothstep(.981,1.,hash(floor(stars)))*(1.-smoothstep(.02,.2,length(fract(stars)-.5)))*max(skyMask,starMask);
 float arc=.78+.05*sin(ray.x*9.+T*.07)+.052*sin(ray.x*4.+T*.2);
 night+=vec3(.08,.38,.32)*exp(-abs(elevation-arc)*10.)*skyMask*fbm(vec2(ray.x*44.+T*.4,elevation*3.));
 if(climate.w<.5){
   col=mix(vec3(l)*vec3(.87,1.01,1.19)+.05*col,col,GOLD);
 }else{
   vec3 dusk=col*vec3(1.,.72,.69)+vec3(.22,.015,.04)*skyMask;
   col=mix(col,dusk,GOLD);
 }
  // Sun and moon follow separate arcs over the far shore.
 float h=clockData.y;
 float azimuth=(h-12.5)*.084-.22;
 float alt=.5+.85*(cos((h-12.5)*.261799)-cos((climate.w<.5?5.4:climate.w<1.5?14.:climate.w<2.5?20.:10.)*.1308997));
 vec2 solar=vec2((angle-azimuth)*3.,elevation-alt);
 float disk=length(solar);
 float sunVisible=skyMask*smoothstep(.48,.62,alt);
 col+=vec3(1.,.63,.24)*sunVisible*(.53*exp(-disk*6.)+1.-smoothstep(.021,.026,disk));
 col+=vec3(.57,.33,.15)*water*exp(-abs(solar.x+wave*.15)*9.)*sat(wave*3.+.16)*DAY;
 vec2 moon=vec2((angle+.15+sin(h*.261799)*.22)*3.,elevation-.81);
 night+=vec3(.55,.72,1.)*skyMask*(.17*exp(-length(moon)*7.)+1.-smoothstep(.038,.041,length(moon)));
 col=mix(night,col,sat(DAY+GOLD*.42));
 if(climate.z>1.5)col=mix(col,vec3(.55,.65,.79)*(.45+.55*DAY),.066+.12*step(2.5,climate.z));
 float clouds=smoothstep(.39,.69,high)*smoothstep(.04,.23,ray.y);
 col=mix(col,vec3(.74,.805,.89)*(.13+.8*DAY),clouds*(climate.z>1.5?.92:.46));
 return col;
}
// Smooth analytical water droplets on a jittered grid: crisp up close, never pixelated.
float glassDrop(vec2 p,float scale,float density,float maxR,float paneDist){
 vec2 g=p*scale;
 vec2 cell=floor(g),f=fract(g);
 vec2 m=mod(cell,256.);
 float h1=fract(sin(dot(m,vec2(127.1,311.7)))*43758.5453);
 if(h1<density)return 0.;
 float h2=fract(sin(dot(m,vec2(269.5,183.3)))*43758.5453);
 float h3=fract(sin(dot(m,vec2(419.2,371.9)))*43758.5453);
 float rad=mix(maxR*.42,maxR,fract(h1*19.3));
 vec2 c=rad+(1.-2.*rad)*vec2(h2,h3);
 vec2 q=(f-c)/rad;
 q.y*=.9;
 float r=length(q);
 float px=paneDist*.0012*scale/rad;
 float edge=max(.14,px);
 float fade=1.-smoothstep(.55,1.85,px);
 float body=1.-smoothstep(1.-edge,1.+edge,r);
 float spec=1.-smoothstep(0.,max(.38,px*1.3),length(q-vec2(-.22,.28)));
 return (body*.13+spec*.82*body)*fade;
}
vec3 glassView(vec3 surface,vec3 fogged){
 vec3 d=P-eye;
 if(options.w<.5||eye.z>=1.97||eye.z<R||abs(eye.x)>W||P.z<2.1)return fogged;
 float tPane=(1.97-eye.z)/d.z;
 vec2 p=eye.xy+d.xy*tPane;
 vec2 uv=(p-vec2(-W+.19,.928))/vec2(2.*W-1.79,1.457);
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return fogged;
 float paneDist=length(d)*tPane;
 vec3 gtex=texture2D(clearGlass,uv).rgb;
 float clear=gtex.r,breath=gtex.g;
 float edge=min(min(p.x+W-.19,W-1.6-p.x),min(p.y-.928,2.385-p.y));
 float beads=fbm(p*41.);
 float fineFog=fbm(p*115.+vec2(3.7,1.9));
 float moisture=.22*(1.-smoothstep(.0,.21,edge))*beads+detail.x*(.22+.24*beads+.14*smoothstep(.42,.8,fineFog));
 float breathFog=breath*(.44+.3*beads+.14*smoothstep(.42,.8,fineFog));
 // Fog regrows as patchy coalescing droplets: big beads return first, small ones last.
 float coalesce=smoothstep(clamp(beads,.18,.8)-.18,clamp(beads,.18,.8)+.18,clear);
 float totalMoisture=sat(moisture*(1.-coalesce)+breathFog);
 vec2 ref=eye.xy+d.xy*((eye.z-R+2.*(2.-eye.z))/d.z);
 float shine=exp(-length((abs(ref)-vec2(W-.16,1.75))*vec2(6.,3.)));
 // Preserve some contrast through backlit glass, even during heavy pours.
 vec3 window=mix(fogged,surface,detail.x*(.19+.23*clear));
 // Residual wetness along wipe edges: soft sheen everywhere, crisp analytical beads on Standard/Full detail.
 float wetStreak=gtex.b*(1.-totalMoisture);
 float wetSheen=wetStreak*(.22+.55*beads);
 float glint=0.;
 if(steamLayers.w>.5 && wetStreak>.02){
   float rim=smoothstep(.06,.55,wetStreak);
   glint=rim*glassDrop(p,78.,.74,.19,paneDist)*.62;
   if(steamLayers.w>1.5){
     glint+=wetStreak*glassDrop(p+vec2(.37,.61),155.,.78,.20,paneDist)*.38;
   }
 }
 // Trails on very damp glass, evaluated only on the pane at Full detail.
 if(steamLayers.w>1.5 && detail.x>.35){
   float lane=floor(p.x*19.);
   float seed=hash(vec2(lane,3.7));
   float along=fract(uv.y+T*(.023+.04*seed)+seed*7.);
   float dx=fract(p.x*19.)-.18-.64*seed-.024*sin(uv.y*63.+seed*21.);
   float run=smoothstep(.35,.8,detail.x)*(1.-clear)*step(.52,seed);
   float bead=1.-smoothstep(.035,.1,length(vec2(dx,(along-.1)*18.)));
   float trail=(1.-smoothstep(.012,.036,abs(dx)))*smoothstep(.094,.11,along)*(1.-smoothstep(.11,.24,along));
   glint+=run*bead*.45;
   totalMoisture*=1.-run*(.38*trail+.2*bead);
 }
 vec3 wetLight=lampRGB*LAMP*.3+vec3(.12,.14,.17)*(.25+.75*DAY);
 vec3 glintLight=mix(wetLight,vec3(.92,.95,1.)*(.22+.55*DAY+.28*LAMP),.58);
 return mix(window,vec3(.83,.854,.88)*(.54+.42*DAY),totalMoisture)+shine*lampRGB*.4*LAMP+wetSheen*wetLight*.28+glint*glintLight;
}
vec3 fire(float power){
 vec2 uv=st;
 float f=clamp(power,0.,1.);
 vec2 q=vec2(uv.x*5.+(id.y-1.)*7.,uv.y*2.-T*2.6);
 float n=fbm(q+vec2(fbm(q+T*.5)*2.,0.));
 float heat=(n*1.9-.3-uv.y*(1.25-f*.47)-pow(abs(uv.x-.5)*2.,4.)*.52)*smoothstep(0.,.28,f);
 vec3 col=vec3(.026,.023,.021)+vec3(.25,.047,.006)*f;
 col+=vec3(1.8,.46,.025)*smoothstep(-.05,.32,heat)*f+vec3(.23,.82,.34)*smoothstep(.28,.65,heat)*f;
 // Only the rear plate is solid. Tongues of flame rise between the logs.
 if(id.y>1.5&&(f<.04||heat<.055*(id.y-1.)||uv.y<.09))discard;
 col+=vec3(.039,.032,.029)*fbm(uv*22.)*(1.-f);
 float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
 return col*smoothstep(-.04,.066,edge)+vec3(.049,.065,.09)*(1.-uv.y);
}
float lamp(vec3 p,vec3 n,vec3 l){
 vec3 d=l-p;
 return (.27+.83*max(0.,dot(n,normalize(d))))/(.054+dot(d,d));
}
float pool(vec2 p,vec2 light){return 1./(.55+sq(p-light));}
vec3 yardLight(vec3 p,vec3 n){
 float hour=clockData.y;
 vec3 sun=normalize(vec3(sin((hour-12.5)*.24),.32+.54*DAY,.71));
 float diff=sat(dot(n,sun));
 float overcast=step(1.5,climate.z);
 float sky=.51+.25*n.y+.24*diff;
 vec3 color=mix(vec3(.16,.24,.41),vec3(.91,.99,1.08),DAY)*sky;
 color+=vec3(.53,.21,.045)*GOLD*(.45+diff);
 color*=1.-overcast*.145;
 float bulbs=pool(p.xz,vec2(site.x-.8,R-.38))+pool(p.xz,vec2(0.,R-1.08))
  +pool(p.xz,vec2(-4.25,-4.8))+pool(p.xz,vec2(-4.32,.56))
  +pool(p.xz,vec2(1.2,-9.6))+pool(p.xz,vec2(5.,-3.))
  +pool(p.xz,weatherFX.zw+vec2(.59,-.08))+site.w*pool(p.xz,site.yz+vec2(1.38,.34));
 return color+vec3(1.,.51,.155)*bulbs*(.49-.23*DAY)*exp(-.64*abs(p.y-.87));
}
vec3 atmosphere(vec3 col){
 if(eye.y<-.42)return mix(col*vec3(.46,.79,.78),vec3(.019,.158,.203)*(.58+.42*DAY),1.-exp(-.53*length(P-eye)));
 return mix(col,vec3(.61,.71,.83)*(.22+.68*DAY),smoothstep(8.,39.,length(P-eye))*(climate.z>1.5?.65:.34));
}
vec3 shade(){
 int k=int(id.x+.5);
 if((k==20||k==22||k==0)&&id.w>10.5+experience.w)discard;
 bool outside=abs(P.x)>W+.055||P.z<R-.065||P.z>2.07||P.y>2.73;
 float winter=max(1.-step(.5,climate.w),weatherFX.x);
 if(k==15){
    if(abs(P.x)<W+.56&&P.z>R-1.15&&P.z<2.52&&P.y<3.6)discard;
    if(P.y<-.14)discard;
    float d=dot(st,st);
    if(d>.88||climate.z<1.5)discard;
    vec3 snow=vec3(.84,.9,1.)*(.54+.5*DAY)*(.9+.15*fract(id.y*7.));
    return snow*(1.-.2*d);
 }
 if(k==19){
    vec3 hand=vec3(.85,.55,.39)*(.65+.37*sat(N.y+.35*N.x))*vec3(1.,.92,.88);
    return hand*id.y*(outside?.82:.69+.38*LAMP);
 }
 if(k==23||k==27||k==32){
    if((k==27||k==32)&&winter<.18)discard;
    vec2 u=P.xz;
    float f=fbm(u*3.)+.15*noise(u*114.);
    float fleck=noise(u*362.);
    vec2 trUv=(u+vec2(12.,16.))/24.;
    vec4 tr=texture2D(tracks,trUv);
    float track=tr.r,stain=tr.g,melt=tr.b,wetness=tr.a;
    float trX=texture2D(tracks,trUv+vec2(1./768.,0.)).r;
    float trZ=texture2D(tracks,trUv+vec2(0.,1./768.)).r;
    vec3 n=normalize(N+vec3(.14*(f-.5)+(track-trX)*2.5,0.,.11*(fleck-.5)+(track-trZ)*2.5));
    vec3 snow=vec3(.81,.875,.98)*(.75+.33*f+.101*fleck);
    vec3 moss=mix(vec3(.122,.108,.056),vec3(.347,.38,.16),f)*(.79+.38*fleck);
    if(climate.w>2.5)moss*=vec3(1.43,.78,.62);
    snow*=1.-.36*track;
    snow+=.17*max(0.,(trX+trZ)*.5-track);
    if(k==23&&stain>.003){
      float halo=smoothstep(.02,.46,stain);
      float core=smoothstep(.32,.92,stain);
      vec3 peeHalo=vec3(.98,.94,.36)*(.85+.20*f+.08*fleck);
      vec3 peeCore=vec3(.95,.80,.13)*(.84+.20*f+.06*fleck);
      snow=mix(snow,mix(peeHalo,peeCore,core),sat(halo*.92));
    }
    float localWinter=k==23?winter*(1.-smoothstep(.52,.98,melt)*.78):winter;
    vec3 base=mix(moss,snow,localWinter);
    if(k==23&&melt>.12&&winter>.15){
      float slushRim=smoothstep(.16,.58,melt)*(1.-smoothstep(.65,.98,melt))*winter;
      vec3 slush=mix(vec3(.78,.72,.28),vec3(.88,.76,.16),sat(stain*1.2))*(.82+.24*f);
      base=mix(base,slush,slushRim*.52);
      float thawed=smoothstep(.72,.99,melt)*winter;
      base=mix(base,moss*vec3(.78,.72,.38),thawed*.45);
    }
    if(k==32)base=mix(snow,vec3(.39,.65,.76),.44);
    if(k==23){
      vec4 sy=texture2D(stainsYard,trUv);
      if(sy.r+sy.g+sy.b>.01)base=stainTint(sy,base,f);
    }
    float ao=smoothstep(-.2,.9,max(abs(P.x)-W,max(R-P.z,P.z-2.)));
    ao*=smoothstep(.88,1.44,length(u-site.yz));
    ao*=smoothstep(.24,.73,length(u-(weatherFX.zw-vec2(1.92,.42))));
    if(k==23)base*=.49+.51*ao;
    base*=mix(vec3(.45,.63,.695),vec3(1.),smoothstep(-.46,-.13,P.y));
    vec3 col=base*yardLight(P,n);
    if(k==23&&wetness>.01){
      vec3 vDir=normalize(eye-P);
      vec3 lDir=normalize(vec3(.25,.78,.58));
      float wetSpec=pow(sat(dot(reflect(-vDir,n),lDir)),34.)*wetness;
      col+=vec3(.95,.88,.48)*wetSpec*(.32+.48*DAY);
    }
    if(climate.z>2.5)col+=vec3(.081,.091,.119)*smoothstep(.46,.66,f)*DAY;
    return atmosphere(col);
 }
 if(k==24||k==25){
    vec2 u=P.xz;
    vec3 ray=normalize(P-eye);
    float horizon=step(-.42,eye.y)*smoothstep(5.2,14.,length(P.xz-eye.xz));
    if(horizon>=1.)return exterior(ray);
    float a=fbm(u*vec2(6.,12.)+T*vec2(.37,-1.62))-.5;
    float b=fbm(u*vec2(15.,7.)-T*.73)-.5;
    float ripple=sin(length(eye.xz-u)*24.-T*6.)*exp(-length(eye.xz-u)*.92);
    vec3 n=normalize(vec3(a*.46,1.,b*.44+.061*ripple));
    vec3 mirror=reflect(ray,n);
    float fr=pow(1.-sat(dot(-ray,n)),3.);
    vec3 deep=k==25?vec3(.093,.31,.285):vec3(.045,.157,.211);
    vec3 reflection=detail.y<.5?vec3(.51,.68,.79)*(.18+.82*DAY)*(.9+.42*b):exterior(mirror);
    vec3 water=mix(deep*yardLight(P,n),reflection,.26+fr*.61);
    water+=vec3(.48,.76,.84)*smoothstep(.29,.48,a+b)*(.14+.34*DAY);
    water+=vec3(1.,.58,.26)*pool(u,vec2(-4.25,-4.8))*(.36+b);
    if(eye.y<-.42)water=vec3(.26,.65,.74)*(.52+a+b+.5*DAY);
    water=atmosphere(water);
    if(horizon>.001)water=mix(water,exterior(ray),horizon);
    return water;
 }
 if(k==26||k==31){
    return vec3(1.,.68,.27)*id.y;
 }
 if(k==29){return fire(site.w);}

 if(k==37){
    // Realistic tinted beer bottle glass with refracted golden lager inside,
    // sloshing meniscus, fine internal foam head, rising micro-bubbles & glossy wet glass reflection.
    vec3 n=normalize(N),v=normalize(eye-P),tint=id.yzw;
    float ndv=sat(abs(dot(n,v)));
    float fr=pow(1.-ndv,3.4);
    float inRoom=outside?0.:1.;
    vec3 lampPos=vec3((W-.21)*(P.x<0.?-1.:1.),1.75,P.z>(1.46+R+.5)*.5?1.46:R+.5);
    vec3 l=outside?normalize(vec3(.24,.82,-.52)):normalize(lampPos-P);
    vec3 skyDir=normalize(vec3(.22,.86,-.38));
    float through=pow(sat(dot(-v,l)),3.)*.75+.25;
    vec3 envLight=outside
      ? yardLight(P,n)*.78+vec3(.14,.15,.17)*(.35+.65*DAY)
      : vec3(.14,.11,.09)+vec3(.44,.34,.24)*LAMP*through+vec3(.15,.16,.19)*DAY+vec3(.18,.07,.02)*FLAME;

    // Thick solid glass wall along bottle silhouette & heavy glass base heel.
    float wallMask=smoothstep(.44,.86,1.-ndv);
    float baseGlass=1.-smoothstep(.02,.072,st.x);
    float innerMask=(1.-wallMask)*(1.-baseGlass*.78);

    // Subtle viewing-angle parallax so the meniscus reads clearly behind the curved glass wall.
    // id.w < -0.5 selects the live held-bottle uniform (slosh + foam); >= 0 encodes per-bottle static fill.
    float th=st.y*6.283185;
    float liveBeer=step(id.w,-.5);
    float fill=liveBeer>.5?sat(beerData.x):sat(id.w);
    float hasBeer=smoothstep(.005,.04,fill);
    float level=mix(-.08,.592,pow(fill,.76));
    vec2 slosh=liveBeer>.5?beerData.yz:vec2(0.);
    float sloshMag=length(slosh);
    float wave=(cos(th)*slosh.x+sin(th)*slosh.y)*.085+.0045*sin(th*2.+T*4.2)*sat(sloshMag*2.5);
    float parallax=-v.y*(1.-ndv*.5)*.038;
    float relH=(st.x+parallax)-(level+wave);

    // Rich dark chestnut-amber (or deep emerald) glass tint — grounded, never neon red.
    float isGreen=smoothstep(.15,.26,tint.g-tint.r*.4);
    vec3 glassTone=mix(vec3(.22,.105,.032),vec3(.075,.21,.07),isGreen);
    vec3 hollowGlass=glassTone*(envLight*.92+vec3(.05,.04,.03))*(.72+.34*sat(n.y+.35));
    // Soft translucent back-wall glow through empty upper neck/shoulder.
    float backRefract=pow(ndv,2.1)*.18*(.45+.35*LAMP*inRoom+DAY*.45);
    hollowGlass+=mix(vec3(.34,.19,.06),vec3(.14,.32,.12),isGreen)*backRefract;

    // Warm golden honey lager inside the bottle (filtered naturally through tinted glass).
    vec3 golden=mix(vec3(.56,.31,.065),vec3(.48,.44,.12),isGreen);
    float coreTrans=pow(ndv,1.35);
    vec3 beerCore=mix(glassTone*.82,golden,coreTrans*.86);
    vec3 beerBody=beerCore*(envLight*(.75+.92*coreTrans)+vec3(.09,.055,.015)*through*(inRoom*LAMP+DAY*.6));

    // Delicate rising carbonation micro-bubbles strictly inside the liquid cavity.
    vec2 bubUv=vec2(st.y*46.,st.x*34.-T*.52);
    vec2 bubCell=floor(bubUv);
    vec2 bubF=fract(bubUv)-.5;
    float bubRnd=hash(bubCell);
    float bubVis=step(.86,bubRnd);
    vec2 bubOff=vec2(hash(bubCell+17.3)-.5,hash(bubCell+41.7)-.5)*.45;
    float bubDot=1.-smoothstep(.04,.15,length(bubF-bubOff));
    float bubMask=bubVis*bubDot*smoothstep(.01,-.035,relH)*innerMask*hasBeer;
    beerBody+=vec3(.92,.76,.44)*bubMask*(.24+.38*coreTrans);

    // Fine creamy foam head & crisp capillary meniscus sitting right atop the liquid inside the glass.
    float foamThick=.018+.024*sat(liveBeer>.5?beerData.w:.22);
    float foamNoise=fbm(vec2(st.y*28.,st.x*95.-T*.06));
    float foamTop=foamThick*(.72+.52*foamNoise);
    float liquidMask=smoothstep(.005,-.006,relH)*hasBeer;
    float foamBand=smoothstep(-.004,.003,relH)*(1.-smoothstep(foamTop*.55,foamTop,relH))*hasBeer;
    vec3 foamTint=mix(vec3(.78,.60,.36),vec3(.72,.78,.56),isGreen);
    vec3 foamCol=foamTint*(.82+.24*foamNoise)*(envLight*.95+vec3(.12,.1,.08));
    // Crisp capillary meniscus line right where liquid curves against the inner glass wall.
    float meniscus=exp(-abs(relH)*260.)*hasBeer*innerMask;

    vec3 interior=mix(hollowGlass,beerBody,liquidMask*innerMask);
    interior=mix(interior,foamCol,foamBand*innerMask*.82);
    interior+=vec3(.88,.66,.34)*meniscus*(.28+.44*coreTrans);

    // Dark refractive glass silhouette edge + subtle chilled condensation micro-sheen on lower glass.
    float dew=noise(vec2(st.y*240.,st.x*320.))*smoothstep(.65,.1,st.x)*(.2+.3*fill);
    vec3 col=mix(interior,glassTone*envLight*.42,wallMask*.74);
    col+=vec3(.16,.18,.20)*dew*.12;

    // Continuous outer wet glass specular streak + crisp Fresnel reflection OVER everything inside.
    vec3 rDir=reflect(-v,n);
    float specMain=pow(sat(dot(rDir,l)),84.)*(.65+.75*LAMP*inRoom+.45*DAY);
    float specRim=pow(sat(dot(rDir,skyDir)),52.)*(.32+.55*DAY);
    float vertStreak=pow(sat(1.-abs(rDir.x*.82+rDir.z*.57)),22.)*(.16+.2*LAMP*inRoom+.14*DAY);
    col+=vec3(1.,.93,.82)*specMain+vec3(.78,.85,.95)*specRim+vec3(.34,.30,.24)*vertStreak;
    col+=vec3(.30,.29,.28)*fr*(.45+.35*LAMP*inRoom+.35*DAY);
    return outside?atmosphere(col):col;
 }
 if(k==21){
    // Coloured glass bottle, lit through by the lamps and the fire.
    vec3 n=normalize(N),v=normalize(eye-P),tint=id.yzw;
    float fr=pow(1.-abs(dot(n,v)),3.);
    vec3 lampPos=vec3((W-.21)*(P.x<0.?-1.:1.),1.75,P.z>(1.46+R+.5)*.5?1.46:R+.5);
    vec3 l=normalize(lampPos-P);
    float through=pow(sat(dot(-v,l)),3.)*.9+.25;
    vec3 base=tint*(.16+.5*LAMP*through+.12*DAY)+tint*FLAME*.08;
    float spec=pow(sat(dot(reflect(-v,n),l)),40.)*(.6+LAMP);
    vec3 col=base*(.75+.35*sat(n.y+.4))+vec3(1.,.86,.62)*spec+vec3(.22,.2,.18)*fr;
    return col;
 }
 if(k>=16&&k<=18){
    if(k==16&&detail.y<.5)return atmosphere(mix(vec3(.073,.18,.124),vec3(.56,.71,.88),winter*sat(N.y))*id.y*(.31+.52*DAY+.27*GOLD));
    float f=fbm(P.xy*17.+P.zz*13.)+.25*noise(P.xz*230.);
    f+=.14*noise(P.yz*171.);
    vec3 pine=vec3(.043,.106,.111)+vec3(.055,.122,.061)*f;
    vec3 snow=vec3(.43,.56,.77)+vec3(.31,.3,.22)*f;
    if(k==18)pine=vec3(.132,.082,.062)*f;
    if(k==17)pine=vec3(.21,.24,.14)*f;
    float mask=smoothstep(.48,.98,N.y*.63+f*.53);
    vec3 tree=mix(pine,snow,mask*winter)*id.y*(.31+.52*DAY+.27*GOLD);
    return atmosphere(tree);
 }
 vec3 p=P,n=normalize(N),v=normalize(eye-p);
 vec3 refl=reflect(-v,n);
 float fres=pow(1.-abs(dot(n,v)),4.);
 vec2 d=p.xz-S;
 float side=W-abs(p.x),end=min(2.-p.z,p.z-R);
 float zD=min(abs(p.z-1.46),abs(p.z-R-.5));
 float lx=p.x<0.?-1.:1.;
 vec3 nearLamp=vec3((W-.21)*lx,1.75,p.z> (1.46+R+.5)*.5?1.46:R+.5);
 float lights=lamp(p,n,nearLamp)*.163;
 float b1=abs(p.x+W-.68),b2=abs(p.z-1.305);
 float under=min(b1,room.z>.5&&p.x<W-1.74?b2:10.);
 if(room.z>1.5&&p.x<W-1.38)under=min(under,abs(p.z-R-.7));
 float strip=.032/(.012+sq(vec2(under+.012,p.y-.62)))*(1.-smoothstep(.62,.75,p.y));
 strip+=.097/(.025+sq(vec2(p.x+W-.13,p.y-1.34)))*smoothstep(1.26,1.43,p.y);
 float glow=FLAME*(.96+.07*sin(T*14.)+.036*cos(T*23.));
 float stove=lamp(p,n,vec3(S.x,.52,S.y-.71))*.17*glow;
 float window=options.w*(.14+.68*DAY)*(.48+.52*sat(n.z+.59*n.y))*exp(-.19*(2.-p.z));
 float ao=.53+.47*smoothstep(.0,.43,min(abs(n.x)>.95?8.:side,min(abs(n.z)>.95?8.:end,abs(n.y)>.95?8.:min(p.y,2.65-p.y))));
 if(p.y<.12){
   ao*=.38+.62*smoothstep(.28,.78,length(d));
   ao*=.35+.65*smoothstep(.09,.43,length(p.xz-B));
   ao*=.29+.71*smoothstep(.76,1.38,p.x+W);
   if(room.z>.5&&p.x<W-1.7)ao*=.32+.68*smoothstep(.62,1.34,2.-p.z);
 }
 if(p.y<.12)ao*=.51+.49*smoothstep(.0,.21,length(abs(p.xz-B)-vec2(.196,.193)));
 if(p.y<.48&&p.y>.42)ao*=.35+.65*smoothstep(.12,.28,length(p.xz-B));
 if(p.y>.76&&p.y<.799&&options.z>.5)ao*=.49+.51*smoothstep(.14,.37,length(p.xz-vec2(-W+.4,.15)));
 if(p.y>.76&&p.y<.799&&room.w>.5)ao*=.36+.64*smoothstep(.083,.261,length(p.xz-vec2(-W+.385,1.57)));
 if(p.z>1.8)ao*=.67+.33*smoothstep(.08,.38,abs(p.x-S.x));
 if(min(side,end)<.04)ao*=.49+.51*smoothstep(.0,.31,abs(p.y-.765));
 vec3 ambient=vec3(.135,.112,.12)+(.09+.16*lampRGB)*LAMP+vec3(.13,.135,.17)*DAY;
 vec3 light=ambient*(.84+.27*n.y)+LAMP*(lights+strip)*lampRGB+stove*vec3(1.,.32,.052)+window*vec3(.78,.89,1.);
 if(fireFX.z>.01&&!outside){
   float ff=.84+.16*sin(T*17.3+p.x*3.)+.09*cos(T*29.1-p.z*4.);
   float cabinFire=lamp(p,n,vec3(fireFX.x,.48,fireFX.y))*.42*fireFX.z*ff;
   light+=cabinFire*vec3(1.25,.38,.06);
 }
 light*=ao;
 light+=experience.x*vec3(.53,.63,.77)*(.19+.81*DAY)*exp(-1.3*length(p.xz-vec2(site.x,R)));
 if(outside){light=yardLight(p,n);window=0.;}
 vec3 col=vec3(.1);
 vec2 uv=(abs(n.y)>.67?p.xz:abs(n.x)>.67?p.zy:p.xy);
 float gr=noise(uv*660.);
 if(k==36){
   if(id.y>1.5){
     float pulse=.78+.22*sin(T*7.5);
     vec3 idleLed=vec3(.32,.21,.12);
     vec3 playLed=vec3(1.15,.88,.52)*pulse;
     col=mix(idleLed,playLed,sat(detail.z));
   }else{
     vec3 sp=texture2D(speakerTex,st).rgb;
     float weave=.94+.1*noise(st*520.);
     col=sp*weave*(light+vec3(.07,.058,.048))*(.82+.24*sat(n.y+.35));
     col+=vec3(.18,.15,.12)*pow(sat(dot(refl,normalize(nearLamp-p))),16.)*LAMP;
     col+=vec3(.08,.075,.07)*fres;
   }
 }else if(k==40){
   vec3 mb=texture2D(matchTex,st).rgb;
   float paper=.95+.08*noise(st*520.);
   col=mb*paper*(light+vec3(.09,.075,.06))*(.82+.24*sat(n.y+.35));
   col+=vec3(.11,.095,.08)*pow(sat(dot(refl,normalize(vec3(.2,.85,-.35)))),14.);
 }else if(k==38){
   vec3 pk=texture2D(cigPackTex,st).rgb;
   float paper=.95+.08*noise(st*480.);
   col=pk*paper*(light+vec3(.09,.075,.06))*(.82+.24*sat(n.y+.35));
   col+=vec3(.14,.12,.1)*pow(sat(dot(refl,normalize(vec3(.2,.85,-.35)))),14.);
 }else if(k==35){
   vec4 lbl=texture2D(beerTex,st);
   if(lbl.a<.45)discard;
   float paper=.95+.07*noise(st*420.);
   col=lbl.rgb*paper*(light+vec3(.09,.075,.06))*(.84+.24*sat(n.y+.35));
   col+=vec3(.24,.21,.17)*pow(sat(dot(refl,normalize(vec3(.2,.85,-.35)))),18.);
 }else if(k==34){
   float a=st.y*6.283185;
   vec2 ang=vec2(cos(a),sin(a));
   float heat=id.z,zone=id.w;
   vec3 litBase=light+vec3(.08,.065,.055);
   if(zone<.5){
     float cork=fbm(vec2(id.y*210.,ang.x*3.1+ang.y*2.7));
     float fleck=fbm(vec2(id.y*480.+7.,ang.y*5.2-ang.x*4.8));
     vec3 base=mix(vec3(.76,.44,.19),vec3(.95,.72,.43),smoothstep(.32,.74,cork*.7+fleck*.3));
     base*=.91+.09*smoothstep(.0,.006,id.y);
     float band=1.-smoothstep(.0005,.0014,abs(id.y-.0318));
     float vents=(1.-smoothstep(.0002,.0008,abs(id.y-.023)))*smoothstep(.84,.96,cos(a*16.));
     base=mix(base,vec3(.92,.74,.34),band)*(1.-vents*.25);
     col=base*litBase*(.78+.28*sat(n.y+.35))+vec3(.55,.42,.2)*band*pow(sat(dot(refl,normalize(vec3(.2,.85,-.35)))),14.);
   }else if(zone<1.5){
     float ribs=.955+.045*sin(id.y*3200.);
     float pulp=noise(vec2(id.y*900.,st.y*120.));
     vec3 paper=vec3(.94,.92,.88)*ribs*(.94+.08*pulp);
     float jag=(fbm(vec2(ang.x*2.6+id.y*35.,ang.y*2.6+4.3))-.5)*.0036;
     float dist=-st.x+jag;
     float charredCig=max(smoothstep(.015,.1,heat),smoothstep(.1238,.1225,id.y-st.x));
     float toast=(1.-smoothstep(.0014,.0058,dist))*charredCig;
     float charMask=(1.-smoothstep(.0003,.0021,dist))*charredCig;
     paper=mix(paper,vec3(.54,.29,.11),toast*.85);
     paper=mix(paper,vec3(.055,.045,.04),charMask*.95);
     float sparkEdge=(1.-smoothstep(.0,.0011,abs(dist-.0004)))*heat;
     float flicker=.82+.18*sin(T*24.+a*7.);
     col=paper*litBase*(.78+.26*sat(n.y+.35))+vec3(2.2,.62,.06)*sparkEdge*flicker*(.65+.85*heat);
   }else if(zone<2.5){
     if(heat<.015){
       float shred=fbm(vec2(ang.x*5.+st.x*400.,ang.y*5.+id.y*180.));
       float deadChar=smoothstep(.1238,.1225,id.y-st.x);
       vec3 raw=mix(vec3(.24,.14,.06),vec3(.48,.3,.13),shred);
       vec3 burnt=mix(vec3(.06,.05,.05),vec3(.26,.25,.24),shred);
       col=mix(raw,burnt,deadChar)*litBase;
     }else{
       float cell=fbm(vec2(ang.x*4.2+T*.18,ang.y*4.2+st.x*380.-T*.12));
       float fine=noise(vec2(ang.x*16.+T*.4,ang.y*16.+st.x*900.));
       float crust=smoothstep(.45,.78,cell*.72+fine*.28);
       float pulse=.92+.08*sin(T*29.+a*5.+st.x*500.);
       float temp=sat(heat*(.55+.78*(1.-crust*.65))+heat*heat*.32)*pulse;
       vec3 baseChar=mix(vec3(.05,.04,.04),vec3(.36,.34,.33),crust*(1.-heat*.72))*litBase;
       vec3 ember=mix(vec3(.85,.07,.01),vec3(2.,.48,.04),smoothstep(.15,.62,temp));
       ember=mix(ember,vec3(3.1,1.85,.68),smoothstep(.62,1.,temp));
       col=baseChar+ember*smoothstep(.06,.85,temp)*(.45+1.15*heat);
     }
   }else{
     float flake=fbm(vec2(ang.x*4.6+id.y*160.,ang.y*4.6+st.x*260.));
     float fineA=noise(vec2(id.y*780.,st.y*180.));
     float ringAsh=.86+.14*sin(id.y*2600.+flake*5.2);
     vec3 ashCol=mix(vec3(.24,.23,.23),vec3(.82,.80,.78),smoothstep(.24,.76,flake*.72+fineA*.28))*ringAsh;
     col=ashCol*litBase*(.76+.3*sat(n.y+.3));
     float bleed=(1.-smoothstep(.0,.0095,st.x))*heat*(1.-smoothstep(.28,.68,flake));
     col+=vec3(1.75,.34,.03)*bleed*(.4+.8*heat);
   }
 }else if(k==33){
   float heat=id.y;
   float steak=mod(floor(id.z+.5),2.);
   float cuts=floor((id.z+.5)*.5);
   vec3 litM=light+vec3(.36,.27,.21);
   if(steak>.5){
     // Rich marbled ribeye steak with creamy fat cap, cross-hatched grill marks & seasoning!
     float w1=fbm(st*vec2(26.,34.)+vec2(4.2,1.7));
     float marble=fbm(st*vec2(48.,76.)+vec2(w1*3.4,-w1*2.6));
     float veins=smoothstep(.62,.83,marble)*.75+smoothstep(.76,.92,fbm(st*vec2(95.,125.)+w1*2.))*.45;
     float rim=smoothstep(.048,.082,abs(st.y)+.14*abs(st.x))*(1.-abs(n.y)*.55);
     float fatCap=sat(rim*1.15+smoothstep(.71,.88,w1)*.22*step(.035,abs(st.y)));
     // Crisp diamond cross-hatch grill sear marks on both faces
     float g1=smoothstep(.64,.95,cos(165.*(st.x+.36*st.y)+.4*w1));
     float g2=smoothstep(.64,.95,cos(165.*(st.x-.36*st.y)-.4*w1));
     float marks=max(g1,g2)*smoothstep(.38,1.12,heat)*smoothstep(.25,.75,abs(n.y));
     // Raw ruby -> seared rose -> caramelized Maillard mahogany -> char
     vec3 flesh=mix(vec3(.66,.11,.10),vec3(.82,.18,.15),w1);
     vec3 fatCol=mix(vec3(.98,.90,.74),vec3(.86,.56,.22),smoothstep(.25,1.25,heat));
     vec3 meat=mix(flesh,fatCol,sat(veins*.72+fatCap*.88));
     vec3 crust=mix(vec3(.44,.16,.06),vec3(.24,.095,.038),smoothstep(.85,1.55,heat))*(.78+.48*w1);
     meat=mix(meat,crust,smoothstep(.15,1.22,heat)*(1.-fatCap*.28));
     meat*=1.-marks*.74;
     // Tenderized seasoning: flaky sea salt & cracked black pepper specks!
     if(cuts>.5){
       float spk=hash(floor(st*210.));
       float pepper=step(.935-.016*cuts,spk)*step(.45,abs(n.y));
       float salt=step(.962-.012*cuts,hash(floor(st*185.+19.3)))*step(.45,abs(n.y));
       meat=mix(meat,vec3(.07,.06,.055),pepper*.85);
       meat=mix(meat,vec3(.96,.95,.92),salt*(.82-.35*smoothstep(.8,1.8,heat)));
     }
     meat=mix(meat,vec3(.065,.05,.044),smoothstep(1.68,2.22,heat+w1*.15));
     col=meat*litM*(.85+.25*noise(st*420.));
     // Juicy rendered-fat glistening sheen!
     float gloss=(.26+.34*smoothstep(.2,1.15,heat))*(1.-marks*.75)*(1.-smoothstep(1.75,2.2,heat));
     col+=vec3(.52,.38,.24)*pow(sat(dot(refl,normalize(vec3(.2,.82,-.38)))),22.)*gloss;
   }else{
     // Plump curved smoky-paprika Polish kiełbasa with blooming diagonal score cuts!
     float fat=fbm(st*vec2(44.,88.));
     float grainS=noise(st*340.);
     float groove=0.;
     float inner=0.;
     for(int i=0;i<3;i++){
       float line=(float(i)-1.)*.068;
       float distC=abs(st.x+.38*st.y-line);
       float openW=.0035+.0042*smoothstep(.25,1.2,heat);
       if(cuts>float(i)+.5){
         groove=max(groove,1.-smoothstep(openW*.45,openW*1.25,distC));
         inner=max(inner,1.-smoothstep(0.,openW*.65,distC));
       }
     }
     float marks=smoothstep(.60,.94,cos(175.*st.x+.45*fat))*smoothstep(.4,1.1,heat);
     vec3 casing=mix(vec3(.74,.23,.12),vec3(.88,.36,.17),fat*.7+grainS*.3);
     vec3 roast=mix(vec3(.56,.19,.065),vec3(.34,.11,.035),smoothstep(.85,1.65,heat))*(.76+.46*fat);
     vec3 meat=mix(casing,roast,smoothstep(.15,1.2,heat));
     meat*=1.-marks*.68;
     // Blooming score cuts expose paler spiced meat inside with toasted edges!
     vec3 cutMeat=mix(vec3(.88,.54,.44),vec3(.52,.23,.11),smoothstep(.4,1.35,heat));
     meat=mix(meat,vec3(.22,.05,.02),groove*.85);
     meat=mix(meat,cutMeat,inner*.82);
     meat=mix(meat,vec3(.07,.055,.048),smoothstep(1.68,2.22,heat+fat*.14));
     col=meat*litM*(.86+.24*grainS);
     // Glossy snappy natural sausage casing reflection
     float snap=.36*(1.-marks*.6)*(1.-groove*.7)*(1.-smoothstep(1.75,2.2,heat));
     col+=vec3(.58,.42,.28)*pow(sat(dot(refl,normalize(vec3(.22,.85,-.35)))),26.)*snap;
   }
 }else if(k==20){
   float bark=fbm(st*vec2(12.,68.))+.11*noise(st*231.);
   col=mix(vec3(.094,.06,.042),vec3(.45,.32,.21),smoothstep(.28,.78,bark))*light;
 }else if(k==22){
   vec2 cut=id.y>1.5?(st-.5)*2.:st;
   float ring=length(cut)+.034*noise(cut*12.);
   float grain=.8+.15*sin(87.*ring)+.15*noise(st*111.);
   col=vec3(.96,.687,.405)*grain*light;
 }else if(k==0){
   vec3 wood=texture2D(cedar,st).rgb;
   wood=mix(vec3(dot(wood,vec3(.3,.57,.13))),wood,.69)*vec3(.94,.78,.655);
   vec3 fireEmit=vec3(0.);
   float charRough=0.;
   {
     // Stains and dynamic fire/char/foam on cabin floor, benches and lower walls.
     vec2 su=(P.xz-vec2(-3.4,-4.2))/vec2(6.8,6.4);
     if(su.x>0.&&su.x<1.&&su.y>0.&&su.y<1.){
       if(scanFX.z>.5&&n.y>.6){
         vec4 sr=texture2D(stainsRoom,su);
         if(sr.r+sr.g+sr.b>.01&&abs(P.y-sr.a*1.275)<.11){
           wood=stainTint(sr,wood,.5+.5*gr);
           wood=mix(wood,vec3(.62,.44,.065),sr.b*.54);
           if(scanFX.x>.01){
             float sp=.75+.25*sin(T*6.5);
             fireEmit+=vec3(.98,.68,.08)*smoothstep(.03,.25,sr.b)*scanFX.x*sp*.55;
             fireEmit+=vec3(.65,1.05,.16)*smoothstep(.03,.25,sr.g)*scanFX.x*sp*.55;
             fireEmit+=vec3(1.05,.12,.28)*smoothstep(.03,.25,sr.r)*scanFX.x*sp*.55;
           }
         }
       }
       vec4 fr=texture2D(fireRoom,su);
       float wallClimb=n.y>.6?1.:exp(-max(0.,P.y-.16)*1.05);
       float actFire=fr.r*wallClimb;
       float charAmt=fr.g*wallClimb;
       float foamAmt=fr.b*wallClimb;
       float embHeat=fr.a*wallClimb;
       if(charAmt>.01||actFire>.01||embHeat>.01||foamAmt>.01){
         // Cracked alligator-char pattern with brown scorch halo & glowing ember veins
         float warp=fbm(uv*7.5+vec2(1.7,3.2));
         float cracks=fbm(uv*26.+warp*1.9);
         float blister=noise(uv*155.);
         float scorchHalo=smoothstep(.03,.34,charAmt+actFire*.4);
         float deepChar=smoothstep(.24,.84,charAmt);
         vec3 scorchCol=wood*vec3(.34,.22,.14);
         vec3 charcoal=mix(vec3(.032,.028,.026),vec3(.13,.12,.115),smoothstep(.45,.88,cracks)*.6+blister*.35);
         wood=mix(wood,scorchCol,scorchHalo*.82);
         wood=mix(wood,charcoal,deepChar*.94);
         charRough=deepChar;
         // Glowing incandescent cracks inside heated/charred wood
         float fissure=smoothstep(.46,.72,cracks)*smoothstep(.05,.45,charAmt+actFire);
         float pulse=.78+.22*sin(T*7.5+uv.x*14.+uv.y*11.);
         float glowMask=fissure*smoothstep(.06,.75,max(embHeat,actFire))*pulse;
         vec3 emberCol=mix(vec3(.95,.14,.015),vec3(2.3,.78,.12),smoothstep(.25,.85,max(embHeat,actFire)));
         fireEmit+=emberCol*glowMask*(.85+1.1*actFire);
         // Surface flame tongues licking along active burning cells
         if(actFire>.04){
           float fNoise=fbm(vec2(uv.x*11.+T*.4,uv.y*9.-T*3.8));
           float tongue=smoothstep(.28,.82,fNoise+actFire*.55)*actFire;
           fireEmit+=mix(vec3(1.5,.34,.02),vec3(2.5,1.35,.28),smoothstep(.35,.9,tongue))*tongue*.9;
         }
         // Frothy matte white fire-extinguisher foam blanket
         if(foamAmt>.02){
           float bubbles=fbm(uv*42.)*.65+blister*.35;
           float fMask=smoothstep(.03,.38,foamAmt*(.75+.45*bubbles));
           vec3 foamCol=vec3(.92,.95,.98)*(.84+.2*bubbles);
           wood=mix(wood,foamCol,fMask*.92);
           fireEmit*=1.-fMask*.85;
         }
         // Radar thermal glow on active fire & hot coals
         if(scanFX.x>.01&&(actFire>.04||embHeat>.15)){
           float tp=.7+.3*sin(T*9.);
           fireEmit+=vec3(1.35,.38,.05)*max(actFire,embHeat*.5)*scanFX.x*tp*.7;
         }
       }
     }
   }
   if(options.y>.5)wood=options.y>1.5?wood*vec3(.48,.47,.54):wood*vec3(1.12,1.28,1.51);
   col=wood*id.y*light+fireEmit;
   col+=vec3(.07,.058,.044)*pow(sat(dot(normalize(nearLamp-p),refl)),17.)*LAMP*(1.-charRough*.85);
   col+=vec3(.17,.17,.21)*fres*window*(1.-charRough*.85);
   col*=.94+.11*gr;
 }else if(k==1||k==11){
   float band=pow(abs(refl.x*.76+refl.z*.65),11.);
   vec3 base=k==1?vec3(.108,.109,.116):vec3(.66,.411,.22);
   col=base*light*(1.+band*1.33)*id.y*(.74+.46*gr);
   col+=vec3(.28,.31,.38)*pow(sat(refl.z),10.)*(.44+DAY*.56);
   col+=vec3(.26,.17,.09)*(fres+pow(sat(dot(normalize(nearLamp-p),refl)),5.))*LAMP;
 }else if(k==2||k==3){
   float strata=fbm(uv*vec2(29.,k==2?180.:32.));
   float a=fbm(uv*87.)*.45+strata*.55;
   col=vec3(.348,.351,.359)*light*(.28+1.15*a*a+.36*gr)*id.y;
   if(k==3){
    col*=.57+.73*sat(n.y+.34);
    vec2 state=vec2(0.,sim.w);
    if(plume.w>.5)state=texture2D(stoneState,clamp((p.xz-S)/vec2(.118,.142)+vec2(3.5,2.5),vec2(.5),vec2(6.5,4.5))/8.).rg;
    col*=1.-.34*state.y;
    col+=glow*(1.-state.x)*vec3(.68,.119,.021)*sat((1.087-p.y)*9.)*sat(1.-n.y);
    col+=state.y*pow(sat(refl.z+.13),11.)*.45;
    if(ladleAim.w>.01){
      float ring=1.-smoothstep(.003,.015,abs(length(p.xz-ladleAim.xy)-.066));
      col+=mix(vec3(.26,.55,.72),vec3(1.,.51,.14),ladleAim.z)*ring*ladleAim.w*.68*sat(n.y+.35);
    }
   }
 }else if(k==4){col=id.y*LAMP*(1.73*lampRGB+.18);
 }else if(k==5){col=fire(FLAME);
 }else if(k==6){
   float a=sin(110.*length(p.xz-B)-T*9.)*(.032+clockData.z*.24)+fbm(uv*25.+T*.26);
   col=vec3(.039,.098,.12)+vec3(.42,.51,.64)*a*a+vec3(.99,.74,.39)*smoothstep(.65,.82,a);
   if(oil.w>.001){
     // Essential oils bloom as a slow spiral that fades into an even tint.
     vec2 o=p.xz-B;
     float r=length(o),ang=atan(o.y,o.x);
     float curl=fbm(o*31.+T*.18)*5.;
     float arms=.5+.5*sin(ang*3.+r*44.-T*(.6+1.8*airflow.z)+curl);
     float bloom=mix(1.,.25+1.5*arms*arms,airflow.z);
     vec3 oily=oil.rgb*(.3+.9*a)+vec3(.99,.86,.6)*smoothstep(.62,.8,a)*.4;
     col=mix(col,oily,sat(oil.w*bloom));
     col+=oil.rgb*.12*fbm(o*90.+T*.5)*oil.w*(1.-airflow.z*.5);
   }
 }else if(k==30){
   float hem=min(st.y,1.-st.y);
   float stripe=step(.041,hem)-step(.069,hem)+step(.081,hem)-step(.094,hem);
   vec3 cotton=mix(vec3(.99,.936,.852),vec3(.11,.35,.37),stripe);
   if(id.z<.5 && detail.w>.001)cotton=mix(cotton,vec3(.35,.24,.13),detail.w*smoothstep(.4,.96,st.y)*(.24+.73*fbm(st*8.)));
   col=cotton*(light+.085)*(.8+.24*noise(st*vec2(215.,390.)))*(.66+.34*abs(n.z));
 }else if(k==39){
   float grain=noise(st*vec2(163.,89.));
   vec3 ice=mix(vec3(.86,.93,1.),id.yzw,.19+.23*noise(st*8.));
   col=ice*(light+.16)*(.91+.19*grain)*(.68+.39*sat(n.y+.35));
   col+=vec3(.20,.23,.26)*smoothstep(.88,.98,grain)*sat(n.y+.24);
 }else if(k==7){
   col=vec3(.99,.936,.852)*light*id.y*(.88+.23*gr)*(.58+.42*sat(n.y+.39));
 }else if(k==8){col=vec3(.26,.36,.117)*light*id.y*(.56+.57*sat(n.y));
 }else if(k==9){col=eye.y<-.42?atmosphere(vec3(0.)):exterior(normalize(P-eye));
 }else if(k==12){
   // Numbered logs disappear as the load burns down. Slot zero is ash.
   float stock=clockData.w-(floor(id.y+.5)-1.);
   if(stock<.001)discard;
   float bark=fbm(st*vec2(57.,133.)+id.y);
   float ember=fbm(p.xy*74.+vec2(0.,T*.39));
   float grain=fbm(st*vec2(9.,42.));
   grain*=.8+.2*sin(id.y*4.);
   vec3 fresh=mix(vec3(.29,.133,.056),vec3(.91,.601,.309),grain)*(.56+.44*sat(n.y+.28));
   float charred=sat(glow*.81+.42*(1.-sat(stock)));
   col=mix(fresh,vec3(.044,.033,.031)*(.37+gr),id.y<.5?1.:charred);
   float cracks=smoothstep(.45,.69,ember*.62+bark*.38+.12*abs(n.y));
   col+=vec3(1.23,.26,.027)*cracks*glow+vec3(.28,.067,.012)*glow*sat(n.y+.47);
 }else if(k==13){
   vec2 q=st-.5;
   float a=atan(q.y,q.x);
   float tick=step(.73,cos(a*48.))*step(.394,length(q));
   col=(vec3(.97,.8,.54)-tick*.63)*light;
   float hand=3.59+clockData.x*.034;
   if(dot(q,vec2(cos(hand),sin(hand)))>0.&&abs(dot(q,vec2(-sin(hand),cos(hand))))<.014||length(q)<.052)col=vec3(.55,.09,.036);
 }else col=vec3(.026,.022,.018)*light;
 if(outside&&k!=9)col=atmosphere(col);
 // Radar / Sense mode expanding sonar scan ring & subtle spatial contour shimmer.
 if((scanFX.x>.005||scanFX.w>.005)&&k!=9){
   float dist=length(P-eye);
   float ring=exp(-pow((dist-scanFX.y)/.24,2.))*scanFX.w;
   float trail=smoothstep(scanFX.y-1.6,scanFX.y,dist)*step(dist,scanFX.y+.18)*scanFX.w*.18;
   float contour=smoothstep(.92,.995,abs(sin(P.y*12.56)))*scanFX.x*.055*exp(-dist*.18);
   vec3 scanCol=mix(vec3(.24,.88,.95),vec3(.98,.78,.28),.35);
   col+=scanCol*(ring*.58+trail+contour);
 }
 return col;
}
void main(){
 vec3 surface=shade();
 vec3 col=glassView(surface,saunaAir(surface));
 gl_FragColor=vec4(col+.008*(hash(gl_FragCoord.xy)-.5),1.);
}
