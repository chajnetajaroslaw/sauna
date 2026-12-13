precision highp float;
varying vec3 P,N;
varying vec2 st;
varying vec4 id;
uniform vec3 eye;
uniform vec4 room,heater,climate,clockData,options,sim,steamLayers,oil,airflow;
uniform sampler2D cedar,land,grain;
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
vec3 saunaAir(vec3 surface){
 float upper=min(steamLayers.x,5.),mixed=min(steamLayers.y,5.);
 if(upper+mixed+sim.z<.006)return surface;
 vec3 path=P-eye;
 if(P.z>1.97)path*=sat((1.97-eye.z)/max(path.z,.001));
 float dist=length(path);
 float depth=0.,warmth=0.;
 float wind=T*(.06+.12*steamLayers.z);
 int steps=steamLayers.w<.5?2:(steamLayers.w<1.5?4:6);
 for(int i=0;i<6;i++){
   if(i>=steps)break;
   vec3 q=eye+path*((float(i)+.5)/float(steps));
   vec2 drift=q.xz*1.54+vec2(.73*q.y+wind,wind*.57-q.y);
   float n=noise(drift)*.57+noise(drift.yx*2.14+vec2(-wind,q.y))*.29+noise(q.xy*5.2+drift+wind)*.14;
   float ceiling=smoothstep(1.48-.12*upper,2.55,q.y+.63*(n-.5));
   float density=(.017*sim.z+upper*(.021+.34*ceiling)+(.086*mixed+.06*mixed*mixed)*(.53+.33*q.y));
   float local=density*mix(.36,1.67,smoothstep(.15,.83,n));
   depth+=local;
   warmth+=local*(.7*FLAME/(.58+sq(q.xz-S)+pow(abs(q.y-.86),2.))+.38*LAMP*exp(-abs(W-abs(q.x))));
 }
 vec3 haze=vec3(.44,.425,.413)+DAY*vec3(.14,.17,.22)+LAMP*vec3(.175,.146,.114);
 haze+=vec3(.254,.108,.023)*min(1.4,warmth/max(.001,depth));
 return mix(surface,haze,1.-exp(-dist*depth/float(steps)));
}
vec3 exterior(){
 vec3 ray=normalize(P-eye);
 float angle=atan(ray.x,ray.z);
 vec2 uv=vec2(.5+(angle+.166)*1.48,.404+atan(ray.y,length(ray.xz))*3.19);
 // The seasonal photos have branches at their edges. Never fold or tile
 // them into the sky. Extend only the clear strip of distant hills.
 float rawX=uv.x;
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
 float openSky=smoothstep(.82,1.,uv.y);
 float openWater=1.-smoothstep(.0,.112,uv.y);
 uv=clamp(uv,.002,.998);
 vec3 col=texture2D(land,uv).rgb;
 // Fade out near branches beyond the left edge instead of stretching them.
 float sideBlend=1.-smoothstep(.012,.13,rawX);
 vec2 farUv=vec2(.68+.07*sin(8.*angle)+.053*ridge,uv.y);
 col=mix(col,texture2D(land,farUv).rgb,sideBlend);
  float high=fbm(ray.xy*12.+vec2(.019*T,.004*T));
 col=mix(col,vec3(.39,.516,.74)+.21*high,openSky);
 col+=smoothstep(.59,.9,uv.y)*.14*(high-.46);
 col=mix(col,vec3(.27,.357,.45)+wave*.18,openWater);
 col+=water*wave*vec3(.14,.155,.19);
 float l=dot(col,vec3(.3,.55,.15));
 float cabin=smoothstep(.15,.55,col.r-col.b)*(1.-smoothstep(.05,.103,length((uv-vec2(.19,.46))*vec2(1.7,1.))));
 float skyMask=smoothstep(.46,.79,l)*smoothstep(.51,.68,uv.y);
 vec3 night=vec3(.036,.103,.224)*l*1.62+vec3(.006,.014,.025)+cabin*vec3(.95,.57,.2);
 vec2 stars=vec2(rawX,uv.y)*vec2(350.,140.);
 night+=smoothstep(.981,1.,hash(floor(stars)))*(1.-smoothstep(.02,.2,length(fract(stars)-.5)))*skyMask;
 float arc=.78+.05*sin(uv.x*9.+T*.07)+.052*sin(uv.x*4.+T*.2);
 night+=vec3(.08,.38,.32)*exp(-abs(uv.y-arc)*10.)*skyMask*fbm(vec2(uv.x*61.+T*.4,uv.y*3.));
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
 vec2 solar=vec2((angle-azimuth)*3.,uv.y-alt);
 float disk=length(solar);
 float sunVisible=skyMask*smoothstep(.48,.62,alt);
 col+=vec3(1.,.63,.24)*sunVisible*(.53*exp(-disk*6.)+1.-smoothstep(.021,.026,disk));
 col+=vec3(.57,.33,.15)*water*exp(-abs(solar.x+wave*.15)*9.)*sat(wave*3.+.16)*DAY;
 vec2 moon=vec2((angle+.15+sin(h*.261799)*.22)*3.,uv.y-.81);
 night+=vec3(.55,.72,1.)*skyMask*(.17*exp(-length(moon)*7.)+1.-smoothstep(.038,.041,length(moon)));
 col=mix(night,col,sat(DAY+GOLD*.42));
 if(climate.z>1.5)col=mix(col,vec3(.55,.65,.79)*(.45+.55*DAY),.066+.12*step(2.5,climate.z));
 // Faint glass reflection and humidity beading at cold edges.
 vec2 pane=(eye+ray*(2.-eye.z)/ray.z).xy;
 float edge=min(min(pane.x+W-.19,W-1.6-pane.x),min(pane.y-.928,2.385-pane.y));
 float mist=min(.85,.23+sim.z*.12+steamLayers.y*.15)*(1.-smoothstep(.0,.21,edge))*fbm(pane*41.);
 vec3 ref=eye+vec3(ray.xy,-ray.z)*(eye.z-R+2.*(2.-eye.z))/ray.z;
 float shine=exp(-length((abs(ref.xy)-vec2(W-.16,1.75))*vec2(6.,3.)));
 return mix(col,vec3(.93,.88,.79),mist)+shine*vec3(.41,.208,.052)*LAMP;
}
vec3 fire(){
 vec2 uv=st;
 float f=clamp(FLAME,0.,1.);
 vec2 q=vec2(uv.x*5.,uv.y*2.-T*2.6);
 float n=fbm(q+vec2(fbm(q+T*.5)*2.,0.));
 float heat=(n*1.9-.3-uv.y*(1.25-f*.47)-pow(abs(uv.x-.5)*2.,4.)*.52)*smoothstep(0.,.28,f);
 vec3 col=vec3(.026,.023,.021)+vec3(.25,.047,.006)*f;
 col+=vec3(1.8,.46,.025)*smoothstep(-.05,.32,heat)*f+vec3(.23,.82,.34)*smoothstep(.28,.65,heat)*f;
 vec2 bricks=uv*vec2(4.,4.);
 bricks.x+=.5*mod(floor(bricks.y),2.);
 float mortar=smoothstep(.01,.06,min(fract(bricks.x),fract(bricks.y)));
 col+=vec3(.123,.078,.049)*mortar*(.33+fbm(uv*49.))*(1.-f);
 float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
 return col*smoothstep(-.04,.066,edge)+vec3(.049,.065,.09)*(1.-uv.y);
}
float lamp(vec3 p,vec3 n,vec3 l){
 vec3 d=l-p;
 return (.27+.83*max(0.,dot(n,normalize(d))))/(.054+dot(d,d));
}
void main(){
 int k=int(id.x+.5);
 if(k==15){
    float d=dot(st,st);
    if(d>.88||climate.z<1.5)discard;
    vec3 snow=vec3(.84,.9,1.)*(.54+.5*DAY)*(.9+.15*fract(id.y*7.));
    gl_FragColor=vec4(saunaAir(snow*(1.-.2*d)),1.);return;
 }
 if(k==19){
    vec3 hand=vec3(.85,.55,.39)*(.65+.37*sat(N.y+.35*N.x))*vec3(1.,.92,.88);
    gl_FragColor=vec4(hand*id.y*(.69+.38*LAMP),1.);return;
 }
 if(k==20){
    float a=fbm(st*vec2(220.,38.));
    vec3 bark=mix(vec3(.26,.17,.117),vec3(.82,.71,.58),smoothstep(.21,.64,a));
    gl_FragColor=vec4(bark*(.49+.43*sat(N.y+.4)),1.);return;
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
    gl_FragColor=vec4(saunaAir(col),1.);return;
 }
 if(k>=16){
    float f=fbm(P.xy*56.)+.25*noise(P.xz*230.);
    float winter=1.-step(.5,climate.w);
    vec3 pine=vec3(.043,.106,.111)+vec3(.055,.122,.061)*f;
    vec3 snow=vec3(.43,.56,.77)+vec3(.31,.3,.22)*f;
    if(k==18)pine=vec3(.132,.082,.062)*f;
    if(k==17)pine=vec3(.21,.24,.14)*f;
    float mask=smoothstep(.48,.98,N.y*.63+f*.53);
    vec3 tree=mix(pine,snow,mask*winter)*id.y*(.31+.52*DAY+.27*GOLD);
    gl_FragColor=vec4(saunaAir(tree),1.);return;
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
 vec3 ambient=vec3(.135,.112,.12)+vec3(.25,.189,.147)*LAMP+vec3(.13,.135,.17)*DAY;
 vec3 light=ambient*(.84+.27*n.y)+LAMP*(lights+strip)*vec3(1.,.55,.224)+stove*vec3(1.,.32,.052)+window*vec3(.78,.89,1.);
 light*=ao;
 vec3 col=vec3(.1);
 vec2 uv=(abs(n.y)>.67?p.xz:abs(n.x)>.67?p.zy:p.xy);
 float gr=noise(uv*660.);
 if(k==0){
   vec3 wood=texture2D(cedar,st).rgb;
   wood=mix(vec3(dot(wood,vec3(.3,.57,.13))),wood,.69)*vec3(.94,.78,.655);
   if(options.y>.5)wood=options.y>1.5?wood*vec3(.48,.47,.54):wood*vec3(1.12,1.28,1.51);
   col=wood*id.y*light;
   col+=vec3(.07,.058,.044)*pow(sat(dot(normalize(nearLamp-p),refl)),17.)*LAMP;
   col+=vec3(.17,.17,.21)*fres*window;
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
    col+=glow*vec3(.68,.119,.021)*sat((1.087-p.y)*9.)*sat(1.-n.y);
    col+=sim.w*pow(sat(refl.z+.13),11.)*.45;
   }
 }else if(k==4){col=id.y*LAMP*vec3(2.,1.27,.64);
 }else if(k==5){col=fire();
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
 }else if(k==7){
   col=vec3(.99,.936,.852)*light*id.y*(.88+.23*gr)*(.58+.42*sat(n.y+.39));
 }else if(k==8){col=vec3(.26,.36,.117)*light*id.y*(.56+.57*sat(n.y));
 }else if(k==9){col=exterior();
 }else if(k==12){
   // Numbered logs disappear as the load burns down. Slot zero is ash.
   float stock=clockData.w-(id.y-1.);
   if(stock<=0.)discard;
   float bark=fbm(st*vec2(57.,133.)+id.y);
   float ember=fbm(p.xy*74.+vec2(0.,T*.39));
   vec3 fresh=mix(vec3(.17,.064,.023),vec3(.81,.52,.25),bark)*(.52+.45*sat(n.y+.28));
   float charred=sat(glow*.81+.42*(1.-sat(stock)));
   col=mix(fresh,vec3(.044,.033,.031)*(.37+gr),id.y<.5?1.:charred);
   float cracks=smoothstep(.45,.69,ember*.62+bark*.38+.12*abs(n.y));
   col+=vec3(1.68,.37,.027)*cracks*glow+vec3(.28,.067,.012)*glow*sat(n.y+.47);
 }else if(k==13){
   vec2 q=st-.5;
   float a=atan(q.y,q.x);
   float tick=step(.73,cos(a*48.))*step(.394,length(q));
   col=(vec3(.97,.8,.54)-tick*.63)*light;
   float hand=3.59+clockData.x*.034;
   if(dot(q,vec2(cos(hand),sin(hand)))>0.&&abs(dot(q,vec2(-sin(hand),cos(hand))))<.014||length(q)<.052)col=vec3(.55,.09,.036);
 }else col=vec3(.026,.022,.018)*light;
 col=saunaAir(col);
 col+=.008*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(col,1.);
}






