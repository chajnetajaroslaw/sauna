precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform vec4 sim,climate,airflow,weatherFX;
uniform vec3 eye;
varying vec3 P,N;
varying vec2 st;
varying vec4 id;
void main(){
 vec3 p=position;
 if(color.x>14.5&&color.x<15.5){
   float rain=step(2.5,climate.z);
   float t=sim.x,k=color.y;
   float v=.58+fract(k*13.)*.68+rain*6.;
   p.y=mod(p.y-t*v,8.)-.51;
   p.x+=weatherFX.y*(.38+rain*.34)*sin(p.y*.6+t*.77+k*.05)+sin(t*.72+k)*.38+sin(t*.28+k*1.24)*.88+uv.y*rain*.004;
   p.z+=.11*sin(t*.4+k);
   float size=(.003+.009*fract(k*4.))*(1.-.52*rain);
   vec3 tangent=normalize(cross(vec3(0.,1.,0.),p-eye));
   p+=tangent*uv.x*size+vec3(0.,uv.y*size*(1.+rain*9.),0.);
   if(climate.z<1.5)p=vec3(0.,-50.,2.);
 }
 if(color.x>15.5&&color.x<16.5){
   p.x+=color.z*.042*sin(p.y*1.2+sim.x*1.64+p.x*.72);
   p.y+=color.z*.022*sin(p.z*2.+sim.x*1.53);
 }
 if(color.x>29.5&&color.x<30.5){
   p.z+=uv.y*(.036+.126*airflow.w)*sin(uv.y*8.-sim.x*(3.+airflow.w*12.)+uv.x*.34);
   p.y-=.22*uv.y*uv.y*(1.-airflow.w);
 }
 P=(world*vec4(p,1.)).xyz;
 N=mat3(world)*normal;id=color;st=uv;
 gl_Position=worldViewProjection*vec4(p,1.);
}
