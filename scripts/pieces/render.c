// Renders one 3D chess piece as raw RGBA, for the 3D sets in make.py.
// Original shapes, drawn for Chess Quest. make.py runs it:  render SIZE KIND MATERIAL BLACK
// KIND: 0 king, 1 knight, 2 rook, 3 pawn, 4 queen, 5 bishop. MATERIAL: 1 stone, 3 metal,
// 4 sky and sea, 5 gold and onyx, 6 porcelain, 7 moon and stars, 8 modern (its own simpler shapes).
// The shapes are distance fields (turned profiles, plus a carved knight), drawn by ray marching.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
typedef struct{float x,y,z;}V;
#define F static inline float
#define I static inline V
I v(float a,float b,float c){V r={a,b,c};return r;} I add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} I mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);} I had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);}
F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} I nrm(V a){return mul(a,1/sqrtf(dot(a,a)));} I mix(V a,V b,float t){return add(mul(a,1-t),mul(b,t));}
F cl(float x,float a,float b){return x<a?a:x>b?b:x;} F smin(float a,float b,float k){float h=cl(.5f+.5f*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h);}
static float poly(const float*p,int n,float x,float y){float d=1e9,s=1;for(int i=0,j=n-1;i<n;j=i++){float ax=p[2*i],ay=p[2*i+1],bx=p[2*j],by=p[2*j+1],ex=bx-ax,ey=by-ay,wx=x-ax,wy=y-ay,t=cl((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1),qx=wx-ex*t,qy=wy-ey*t,q=qx*qx+qy*qy;if(q<d)d=q;int a=y>=ay,b=y<by,c=ex*wy>ey*wx;if((a&&b&&c)||(!a&&!b&&!c))s=-s;}return s*sqrtf(d);}
F sph(V p,V c,float r){V q=add(p,mul(c,-1));return sqrtf(dot(q,q))-r;}
F box(V p,V c,V b,float r){float x=fabsf(p.x-c.x)-b.x+r,y=fabsf(p.y-c.y)-b.y+r,z=fabsf(p.z-c.z)-b.z+r;float ox=fmaxf(x,0),oy=fmaxf(y,0),oz=fmaxf(z,0);return sqrtf(ox*ox+oy*oy+oz*oz)+fminf(fmaxf(x,fmaxf(y,z)),0)-r;}
static const float PK[]={0,0,.3,0,.31,.05,.27,.1,.25,.13,.19,.17,.14,.28,.115,.45,.12,.56,.19,.59,.19,.625,.13,.65,.17,.82,.185,.85,.1,.895,0,.91};
static const float PP[]={0,0,.25,0,.255,.045,.225,.09,.2,.11,.15,.15,.115,.22,.105,.29,.165,.31,.165,.34,0,.355};
static const float PR[]={0,0,.29,0,.3,.05,.26,.1,.235,.13,.185,.18,.16,.3,.15,.48,.16,.52,.225,.55,.225,.74,0,.74};
static const float PB[]={0,0,.29,0,.3,.05,.26,.1,.24,.14,.2,.18,0,.2};
static const float KN[]={-.17,.14,.2,.14,.215,.3,.21,.46,.15,.62,.05,.71,-.015,.735,-.045,.8,-.085,.72,-.15,.66,-.2,.57,-.265,.485,-.28,.435,-.245,.385,-.19,.39,-.14,.43,-.055,.44,-.04,.41,-.09,.33,-.16,.24};
static const float PQ[]={0,0,.3,0,.31,.05,.27,.1,.25,.13,.19,.17,.14,.28,.11,.44,.115,.54,.185,.57,.185,.605,.12,.63,.15,.74,.225,.86,.19,.87,.1,.85,0,.88};
static const float PBI[]={0,0,.28,0,.29,.05,.25,.1,.23,.13,.165,.17,.105,.27,.08,.4,.085,.43,.165,.455,.165,.49,.1,.51,.185,.57,.222,.635,.212,.71,.165,.79,.1,.87,.04,.93,0,.95};
/* The Modern set's profiles. */
static const float MK[]={0,0,.27,0,.275,.03,.26,.06,.12,.6,.2,.68,.2,.72,0,.74};
static const float MQ[]={0,0,.27,0,.275,.03,.26,.06,.105,.58,.215,.8,.2,.83,0,.79};
static const float MB[]={0,0,.25,0,.255,.03,.24,.06,.085,.46,.17,.55,.2,.64,.18,.74,.1,.87,.03,.94,0,.95};
static const float MP[]={0,0,.22,0,.225,.03,.21,.06,.08,.36,0,.38};
static const float MR[]={0,0,.27,0,.275,.03,.26,.06,.165,.5,.22,.56,.22,.74,0,.74};
static const float MN[]={0,0,.27,0,.275,.03,.26,.06,.2,.17,0,.19};
/* How high each piece's collar is, for painted bands. */
static const float COL[]={.6,.155,.535,.325,.588,.472};
int kind,matl,blk;
/* The cut in the bishop's hat: a slanted slot from the top right edge to the middle, facing the player. */
static float cut(V p){float x=p.x-.0f,y=p.y-.63f,ca=.6f,sa=.8f,al=x*ca+y*sa,ac=-x*sa+y*ca;return fmaxf(fabsf(ac)-.03f,fmaxf(-al,-p.z));}
static float map(V p){float r=sqrtf(p.x*p.x+p.z*p.z),R=matl==2?.028f:.008f,d;
 #define L(P) (poly(P,sizeof(P)/8,r,p.y)-R)
 if(matl==8&&kind!=1){R=.012f;
  if(kind==0){d=L(MK);d=smin(d,box(p,v(0,.85,0),v(.045,.14,.04),.02),.02);d=fminf(d,box(p,v(0,.88,0),v(.12,.042,.04),.02));}
  else if(kind==4){d=L(MQ);d=smin(d,sph(p,v(0,.88,0),.085),.02);}
  else if(kind==5){d=L(MB);d=fmaxf(d,-cut(p))*.85f;}
  else if(kind==3){d=L(MP);d=smin(d,sph(p,v(0,.46,0),.15),.02);}
  else{d=L(MR);float in=fmaxf(r-.14f,.62f-p.y);d=fmaxf(d,-in);float g=fmaxf(fminf(fabsf(p.x*.8f+p.z*.6f),fabsf(p.z*.8f-p.x*.6f))-.045f,.63f-p.y);d=fmaxf(d,-g)*.9f;}
  return d;}
 if(kind==0){d=L(PK);d=smin(d,box(p,v(0,.985,0),v(.032,.085,.028),.012),.012);d=fminf(d,box(p,v(0,.995,0),v(.078,.03,.028),.012));if(matl==2)d-=.006;}
 else if(kind==4){d=L(PQ);float a=atan2f(p.z,p.x)+.39f,s=6.2831853f/8;a=a-s*roundf(a/s);float qx=r*cosf(a)-.235f,qz=r*sinf(a);d=fmaxf(d,-(sqrtf(qx*qx+qz*qz+(p.y-.885f)*(p.y-.885f))-.058f))*.9f;d=smin(d,sph(p,v(0,.91,0),.05),.012);}
 else if(kind==5){d=L(PBI);d=smin(d,sph(p,v(0,.965,0),.042),.01);
  d=fmaxf(d,-cut(p))*.85f;}
 else if(kind==3){d=L(PP);d=smin(d,sph(p,v(0,.475,0),.155),.015);}
 else if(kind==2){d=L(PR);float in=fmaxf(r-.145f,.64f-p.y);d=fmaxf(d,-in);float a=atan2f(p.z,p.x)+.35f,s=6.2831853f/6;a=a-s*roundf(a/s);float c=fmaxf(fabsf(r*sinf(a))-.036f,.655f-p.y);d=fmaxf(d,-c)*.9f;}
 else{d=matl==8?L(MN):L(PB);float ca=.93f,sa=.36f;float x=p.x*ca-p.z*sa,z=p.x*sa+p.z*ca;float e=poly(KN,sizeof(KN)/8,x,p.y);float th=.085f+.05f*cl((.5f-p.y)/.35f,0,1)-.03f*cl((-x-.12f)/.15f,0,1);float rr=matl==2?.06f:.045f;float a=e+rr,b=fabsf(z)-th+rr;float k=sqrtf(powf(fmaxf(a,0),2)+powf(fmaxf(b,0),2))+fminf(fmaxf(a,b),0)-rr;
  /* mane groove, eye, nostril */ float g=fabsf(sqrtf(powf(x+.06f,2)+powf(p.y-.42f,2))-.2f);if(x>.0f)k+= .010f*expf(-g*g/.00012f);
  float ey=sqrtf(powf(x+.105f,2)+powf(p.y-.585f,2)+powf(fabsf(z)-th,2));k+=.018f*expf(-ey*ey/.0005f);
  d=smin(d,k,.03f)*.75f;}
 return d;}
F h3(int x,int y,int z){unsigned n=x*374761393u+y*668265263u+z*2147483647u;n=(n^(n>>13))*1274126177u;return((n^(n>>16))&0xffff)/65535.f;}
static float noise(V p){int x=floorf(p.x),y=floorf(p.y),z=floorf(p.z);float a=p.x-x,b=p.y-y,c=p.z-z,s=0;a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);for(int i=0;i<8;i++)s+=h3(x+(i&1),y+(i>>1&1),z+(i>>2))*((i&1)?a:1-a)*((i>>1&1)?b:1-b)*((i>>2)?c:1-c);return s;}
static float fbm(V p){return .5f*noise(p)+.25f*noise(mul(p,2.1f))+.125f*noise(mul(p,4.3f))+.0625f*noise(mul(p,8.7f));}
static V sky(V d){float t=cl(d.y*.5f+.5f,0,1);V c=mix(v(.25,.27,.3),v(.95,.97,1),t*t);float w=cl((fabsf(d.x+.55f)<.28f&&d.y>.25f&&d.y<.85f)?1:0,0,1);return add(c,mul(v(1,1,1),w*1.1f));}
int main(int c,char**a){int S=atoi(a[1]),AA=3;kind=atoi(a[2]);matl=atoi(a[3]);blk=atoi(a[4]);
 V light=nrm(v(-.55,.9,.6)),fw=nrm(v(0,-.42,-1)),rt=v(1,0,0),up=nrm(v(0,1,-.42));unsigned char*im=malloc(S*S*4);
 for(int j=0;j<S;j++)for(int i=0;i<S;i++){V col=v(0,0,0);float al=0;for(int s=0;s<AA*AA;s++){float px=((i+(s%AA+.5f)/AA)/S-.5f)*1.34f,py=(.5f-(j+(s/AA+.5f)/AA)/S)*1.34f;
  V o=add(add(v(0,.5,0),mul(rt,px)),add(mul(up,py),mul(fw,-3)));float t=1.5f;int hit=0;for(int k=0;k<220;k++){float d=map(add(o,mul(fw,t)));if(d<.0006f){hit=1;break;}t+=d*.8f;if(t>5)break;}
  if(!hit){continue;}
  V p=add(o,mul(fw,t));float e=.0012f;V n=nrm(v(map(v(p.x+e,p.y,p.z))-map(v(p.x-e,p.y,p.z)),map(v(p.x,p.y+e,p.z))-map(v(p.x,p.y-e,p.z)),map(v(p.x,p.y,p.z+e))-map(v(p.x,p.y,p.z-e))));
  float ao=1;for(int k=1;k<6;k++){float h=.035f*k;ao-=(h-map(add(p,mul(n,h))))*1.5f/k;}ao=cl(ao,.15f,1);
  float sh=1,ts=.02f;for(int k=0;k<50&&ts<1.5f;k++){float d=map(add(p,mul(light,ts)));sh=fminf(sh,12*d/ts);if(sh<.01f)break;ts+=cl(d,.01f,.06f);}sh=cl(sh,0,1);
  V base;float gl,refl;if(matl==0){float ring=sqrtf(powf(p.x+.35f+.06f*noise(mul(p,3)),2)+powf(p.z+.5f,2))*26+noise(v(p.x*5,p.y*1.5f,p.z*5))*2.2f;float g=.5f+.5f*sinf(ring*2.2f);g=g*.6f+.4f*noise(v(p.x*70,p.y*6,p.z*70));base=blk?mix(v(.13,.055,.03),v(.27,.125,.06),g):mix(v(.72,.48,.25),v(.9,.70,.44),g);gl=.35f;refl=.05f;}
  else if(matl==1){float w=fabsf(fbm(v(p.x*4+3*blk,p.y*4,p.z*4))-.47f);float vn=expf(-w*w/.0009f);float cloud=fbm(mul(p,3));base=blk?mix(mix(v(.035,.07,.06),v(.07,.14,.115),cloud),v(.55,.66,.6),vn*.6f):mix(mix(v(.86,.86,.86),v(.97,.96,.94),cloud*1.2f),v(.42,.44,.48),vn*.6f);gl=.7f;refl=.07f;}
  else if(matl==2){base=blk?v(.09,.16,.42):v(.97,.86,.62);gl=.9f;refl=.06f;}
  else if(matl==4){float t=fmaxf(-dot(fw,n),0);t=t*t;base=blk?mix(v(.01,.035,.13),v(.05,.19,.44),t):mix(v(.50,.76,.84),v(.95,.99,1),t);gl=1;refl=.3f;}
  else if(matl==5){int trim=p.y<.05f||fabsf(p.y-COL[kind])<.022f;if(!blk||trim){base=blk?v(.95,.70,.30):v(1,.84,.46);gl=.6f;refl=.75f;}else{base=v(.035,.035,.045);gl=.9f;refl=.16f;}}
  else if(matl==6){int band=(p.y>.015f&&p.y<.05f)||fabsf(p.y-COL[kind])<.018f;if(kind!=1){/* a ring of painted dots */float an=atan2f(p.z,p.x)*10/6.2831853f+.5f,dx=(an-roundf(an))*.62831853f*sqrtf(p.x*p.x+p.z*p.z),dy=p.y-(kind==3?.115f:.235f);if(dx*dx+dy*dy<.0008f)band=1;}float w=fbm(v(p.x*9,p.y*9,p.z*9));base=blk?(band?v(.95,.78,.42):mix(v(.03,.09,.33),v(.06,.17,.5),w)):(band?v(.10,.26,.66):v(.95,.95,.93));gl=.95f;refl=.1f;}
  else if(matl==7){if(blk){base=mix(v(.035,.05,.2),v(.22,.09,.40),cl(p.y*1.1f,0,1));V q=mul(p,26);int X=floorf(q.x),Y=floorf(q.y),Z=floorf(q.z);if(h3(X,Y,Z)>.86f){V m=v(X+.3f+.4f*h3(Y,Z,X),Y+.3f+.4f*h3(Z,X,Y),Z+.3f+.4f*h3(X,Z,Y));V dd=add(q,mul(m,-1));float g=expf(-dot(dd,dd)/.05f);base=mix(base,h3(Z,Y,X)>.5f?v(1,.85,.45):v(1,1,1),cl(g*1.4f,0,1));}}
   else{base=v(.99,.93,.74);V q=mul(p,8.5f);int X=floorf(q.x),Y=floorf(q.y),Z=floorf(q.z);for(int i=-1;i<2;i++)for(int j2=-1;j2<2;j2++)for(int k2=-1;k2<2;k2++){int A=X+i,B2=Y+j2,C2=Z+k2;if(h3(A,B2,C2)<.45f)continue;V m=v(A+h3(B2,C2,A),B2+h3(C2,A,B2),C2+h3(A,C2,B2));V dd=add(q,mul(m,-1));float R2=.22f+.28f*h3(C2,B2,A),g=sqrtf(dot(dd,dd))/R2;if(g<1)base=mul(v(.99,.93,.74),.72f+.12f*g);else if(g<1.2f)base=v(1,.98,.88);}}gl=.35f;refl=.05f;}
  else if(matl==8){base=blk?v(.10,.115,.15):v(.95,.92,.86);gl=.35f;refl=.06f;}
  else{base=blk?v(.40,.18,.075):v(.9,.91,.94);gl=.5f;refl=.75f;}
  if(kind==5&&cut(p)<.006f&&p.y>.52f){base=blk?v(.93,.9,.82):v(.1,.12,.17);gl=.1f;refl=0;ao=fmaxf(ao,.75f);if(blk)sh=fmaxf(sh,.7f);}
  float nl=fmaxf(dot(n,light),0)*sh;V rd=add(fw,mul(n,-2*dot(fw,n)));float fr=powf(1-fmaxf(-dot(fw,n),0),5);float sp=powf(fmaxf(dot(rd,light),0),matl==0?28:90)*sh;
  float amb=(.38f+.22f*n.y+.12f*cl(-n.x,0,1))*ao;V cc;if(refl>.7f){V en=sky(rd);cc=add(mul(had(base,en),.95f*(.45f+.55f*ao)),mul(had(base,v(1,1,1)),.25f*nl));if(matl==5)cc=add(cc,mul(base,.2f*ao));}else{cc=mul(base,amb+.85f*nl);cc=add(cc,mul(sky(rd),(refl*.6f+fr*.35f)*ao));}
  if(matl==4)cc=add(cc,mul(base,.45f*fmaxf(-dot(n,light)+.35f,0)));cc=add(cc,mul(v(1,1,1),sp*gl));col=add(col,v(powf(cl(cc.x,0,1),1/1.25f),powf(cl(cc.y,0,1),1/1.25f),powf(cl(cc.z,0,1),1/1.25f)));al+=1;}
  float n=AA*AA;unsigned char*q=im+4*(j*S+i);float A=al/n;if(A>0){q[0]=255*cl(col.x/al,0,1);q[1]=255*cl(col.y/al,0,1);q[2]=255*cl(col.z/al,0,1);}q[3]=255*cl(A,0,1);}
 fwrite(im,1,S*S*4,stdout);}
