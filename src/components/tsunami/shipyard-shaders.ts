// Shared PBR extensions. Heights are in local vessel units. Normal and albedo
// tiles use continuous derivatives so adjacent boards can use different cuts.
export const fields = /* glsl */ `
  varying vec2 vCut;
  varying vec3 vPiece;
  varying vec3 vSight;
  varying float vWaveGap;
  uniform float uTime;
  uniform float uStormIntensity;
  uniform vec3 inlayColor;
  uniform float vessel;
  uniform float part;
  uniform float canvasWear;
  uniform vec3 seaBounce;

  float dies(float x) {
    return fract(52.9821 * fract(0.06711056 * x + .00583715 * x * x));
  }
  float etched(float dist, float radius, float footprint) {
    float aa = max(.0001,.55 * footprint);
    return (1.-smoothstep(radius-aa,radius+aa,dist)) * min(1., radius / aa * 1.65);
  }
  float saltAt(vec2 p) { return texture2D(roughnessMap,p).r; }

  // Diffuse bounce from white water. Surface contact is sampled on the
  // geometric swell, with a broken wet fringe from short chop on the timber.
  vec3 sprayLight(float h, float rough, float wet) {
    float band = exp(-max(0.,h)*6.) * (.53+.47*wet);
    float fringe = exp(-abs(h-.048)*22.)*smoothstep(.21,.81,rough);
    return seaBounce*(.42*band+fringe*.51);
  }
  vec3 marineBump(vec3 N, vec3 eyePosition, float relief) {
    vec3 qx = dFdx(eyePosition), qy = dFdy(eyePosition);
    vec3 sx = cross(qy,N), sy = cross(N,qx);
    float area = dot(qx,sx);
    vec3 gradient = (dFdx(relief)*sx + dFdy(relief)*sy) * (sign(area) / max(abs(area),1e-9));
    return normalize(N - gradient * inversesqrt(1. + 4. * dot(gradient,gradient)));
  }
`;

export const commonBody = /* glsl */ `
  vec2 motif = vCut;
  vec2 plain = motif;
  float textureWeight = 1.;
  float relief = 0.;
  float transmissionGain = 0.;
  bool intact = canvasWear < 1.;
  bool hybrid = vessel > 2.5;
`;
export const albedo = /* glsl */ `
  vec3 fibers = textureGrad(map,motif,dFdx(plain),dFdy(plain)).rgb;
  diffuseColor.rgb *= mix(vec3(1.), fibers, textureWeight);
  roughnessFactor = clamp(roughnessFactor,.072,.96);
  metalnessFactor = clamp(metalnessFactor,0.,.94);
`;
export const surfaceNormal = /* glsl */ `
  vec3 fiberN = textureGrad(normalMap,motif,dFdx(plain),dFdy(plain)).xyz * 2. - 1.;
  fiberN.xy *= normalScale * textureWeight;
  mat3 threads = getTangentFrame(-vViewPosition,normal,plain);
  threads[0] *= faceDirection;
  threads[1] *= faceDirection;
  normal = marineBump(normalize(threads * fiberN),-vViewPosition,relief);
`;

export const woodSurface = /* glsl */ `
  float contact = 0.;
  bool deck = part == 1.;
  bool hull = part == 2.;
  bool fracture = part == 3.;
  bool boards = deck || hull || fracture;
  bool cutEnd = part == 4.;
  float pitch = hybrid ? .123 : .087;
  vec2 plane = vec2(vPiece.z,deck ? vPiece.x : vPiece.y);
  vec4 weather = texture2D(roughnessMap,plane * vec2(.95,1.23));
  vec4 abrasion = texture2D(roughnessMap,plane * vec2(1.75,3.85) + vPiece.x*.41);
  float worn = weather.r * .66 + abrasion.r * .34;
  float waterline = vWaveGap + .16*(worn-.5) + .018*sin(vPiece.z*11.-uTime*3.);
  float wet = 1.-smoothstep(.045,.42,waterline);
  float rain = smoothstep(.31,.79,weather.r*.68+.32*abrasion.g) * min(1.,uStormIntensity*.62);
  float stain = (worn - .50)*.48;
  diffuseColor.rgb *= (1.+stain) * (1.-.22*wet-.055*rain);
  totalEmissiveRadiance += sprayLight(waterline,abrasion.r,wet) * (.41+1.72*diffuseColor.rgb);
  roughnessFactor *= mix(.95, .57,wet) * mix(1.04,.76,rain);
  roughnessFactor += (weather.g-.75)*.56 + abrasion.b*.08;
  relief += .0009 * (abrasion.r-.5) + .0017*weather.a;

  if(boards) {
    float gauge = deck ? vPiece.x / pitch + .5 : vCut.y * 18.;
    if(fracture) {
      // Preserve the varying strake widths on the existing broken quarter.
      float v = vCut.y;
      gauge = min(v/.15,1.) + clamp((v-.15)/.16,0.,1.) + clamp((v-.31)/.18,0.,1.)
            + clamp((v-.49)/.19,0.,1.) + clamp((v-.68)/.17,0.,1.) + max(0.,v-.85)/.15;
    }
    float row = floor(gauge), across = fract(gauge);
    float boardLength = vPiece.z / pitch;
    float rowSeed = dies(row + 31.);
    // Stagger scarfs, keep caulking thin, put plugs on either side of the scarf.
    float joint = boardLength / (hybrid ? 13. : 16.) + fract(row * .371 + .28);
    float end = abs(fract(joint+.5)-.5) * (hybrid ? 13. : 16.);
    float margin = min(across,1.-across);
    float aa = fwidth(gauge), endAA = fwidth(boardLength);
    float caulk = etched(margin,.021,aa);
    float butt = etched(end,.015,endAA);
    vec2 bung = vec2(abs(end-.135),abs(margin-.215));
    float plug = etched(length(bung),.048,max(aa,endAA));
    float head = etched(length(bung),.023,max(aa,endAA));
    float lift = smoothstep(.0,.08,margin) * smoothstep(.0,.068,end);
    float bevel = (1.-lift) * (1.-smoothstep(.04,.35,aa));
    float edge = max(butt,caulk);
    float chip = smoothstep(.57,.81,abrasion.r+.21*bevel+.42*abrasion.b);
    float boardSeed = dies(row+floor(joint)*41.+24.);
    float mottled = .78 + .25*rowSeed + .16*boardSeed;
    // Different runs of the same timber have different red and amber casts.
    diffuseColor.rgb *= mottled * vec3(1.+.12*(boardSeed-.5),1.,1.-.19*(boardSeed-.5));
    plain = vec2(plane.x*.79,gauge*.137);
    motif = plain + vec2(boardSeed,rowSeed);
    // Water sits in the fine hollows between weathered, slightly crowned boards.
    relief += -.0025*bevel - .0017*edge + .0006*head + .0015*across*(1.-across);
    float highLine = .0;
    if(deck) {
      // More scuffing down the centre and in the working area aft of the mast.
      float foot = (1.-smoothstep(.0,.39,abs(vPiece.x))) * smoothstep(.28,.78,worn);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.36,.28,.18),foot*.20);
      float radius = abs(vPiece.x);
      float mast = length(vPiece.xz-vec2(0.,hybrid ? .23 : .12));
      if(hybrid) mast = min(mast,length(vPiece.xz-vec2(0.,1.23)));
      float threshold = hybrid ? .61 : .31;
      // Low, soft contact shadows of the fixed deck fittings. Footprints
      // correspond to the hatch coaming, rope flake and winches in deck-gear.
      float scaleDeck = hybrid ? 1.44 : 1.;
      float winchZ = hybrid ? 1.614 : .878;
      vec2 coaming = abs(vPiece.xz - vec2(0.,hybrid ? .728 : .456)) / scaleDeck - vec2(.157,.15);
      float hatch = length(max(coaming,vec2(0.)));
      vec2 ropeVec = (vPiece.xz - vec2(0.,winchZ))/scaleDeck + vec2(.153,.052);
      float coil = abs(length(ropeVec*vec2(1.,.617))-.059);
      float windlass = length(vPiece.xz-vec2(0.,winchZ))/scaleDeck;
      float drum = length(vec2(radius,vPiece.z) - (hybrid ? vec2(.597,-.408) : vec2(.369,-.119)))/scaleDeck;
      float fitting = min(windlass-.059,drum-.046);
      contact = .54*exp(-max(0.,mast/scaleDeck-.042)*22.) + .17*smoothstep(threshold,threshold+.16,radius);
      contact += .60*exp(-hatch*31.) + .57*exp(-max(.0,fitting)*42.);
      contact += .30*(1.-smoothstep(.026,.054,coil));
      if(hybrid) {
        vec2 house = abs(vPiece.xz-vec2(0.,-1.515))-vec2(.474,.419);
        contact += .58*exp(-length(max(house,vec2(0.)))*11.);
      } else {
        contact += .47*exp(-max(.0,length(vPiece.xz-vec2(-.23,-1.10))-.052)*42.);
      }
      contact = min(.78,contact);
      roughnessFactor += foot*.06 + .12*contact;
    } else {
      float plank = hull ? min(gauge,18.-gauge) : gauge;

      float wornThrough = (chip*.79+.17*bevel+.07*(worn-.5)) * (hybrid ? .56 : .94);
      float score = smoothstep(.44,.62,weather.r + .32*abrasion.b) * smoothstep(.71,1.,weather.g);
      float wear = clamp(wornThrough+.37*score,0.,1.);
      // Mineral paint over timber. Chips in the topcoat expose lighter wood.
      float paint = 1.-smoothstep(4.74,4.96,plank);
      float pigment = paint*(1.-wear)*(fracture ? .54 : .94);
      diffuseColor.rgb = mix(diffuseColor.rgb,inlayColor*(.75+.37*mottled+.30*stain),pigment);
      textureWeight -= pigment * .38;
      highLine = etched(abs(plank-.82),.035,aa)*(1.-wear*.8);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.32,.36,.38),highLine*.74);
      float splash = waterline - .099 + .058*(weather.r-.5) + .008*(abrasion.g-.65);
      float salt = exp(-abs(splash)*44.)*smoothstep(.37,.78,abrasion.r);
      float run = texture2D(roughnessMap,plane*vec2(.28,1.82)).b;
      float rust = smoothstep(.52,.84,saltAt(plane*vec2(5.,.28))) * smoothstep(.1,1.6,plank);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.16,.075,.038),rust*.28);
      diffuseColor.rgb += vec3(.07,.068,.05)*(salt+run*.25+chip*.36);
      roughnessFactor += .10*wear-.046*highLine;
      relief += .0006*pigment - .00065*score;
      if(fracture) {
        float raw = (1.-smoothstep(.006,.065,min(vCut.x,1.-vCut.x)+.025*(weather.r-.5))) * (.38+.62*abrasion.g);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.235,.11),raw*.7);
        relief -= .002*raw;
      }
    }
    diffuseColor.rgb *= 1.-.68*edge-.14*bevel-.36*plug+.22*head;
    roughnessFactor += .18*edge + .064*plug - .11*head;
  } else if(cutEnd) {
    float grain = length((vCut - vec2(.47,.58))*vec2(1.,1.42));
    float growth = sin(grain*92. + weather.r*5.) * (1.-smoothstep(.01,.04,fwidth(grain)));
    diffuseColor.rgb *= .96 + .135*growth;
    relief += .0003*growth;
  } else {
    plain = motif = vCut * vec2(1.35,.58);
    textureWeight = .75;
    if(vessel<1.5)roughnessFactor=max(.54,roughnessFactor);
  }
`;

export const timberContact = /* glsl */ `
  reflectedLight.indirectDiffuse *= 1.-contact;
  reflectedLight.indirectSpecular *= 1.-contact;
  reflectedLight.directDiffuse *= 1.-.40*contact;
  reflectedLight.directSpecular *= (1.-.77*contact)*(vessel<1.5?.49:1.);
`;

export const sailSurface = /* glsl */ `
  bool torn = part == 1.;
  vec2 cloth = vPiece.zy;
  plain = motif = cloth * (hybrid ? 1.82 : 2.14);
  vec4 salt = texture2D(roughnessMap,cloth * 1.48);
  vec4 spray = texture2D(roughnessMap,cloth * vec2(3.7,2.2));
  float dirt = salt.r*.61 + spray.r*.39;
  float wet = smoothstep(.51,.81,dirt);
  float staining = smoothstep(.62,.87,spray.r*.78 + salt.g*.25);
  float bleaching = smoothstep(.46,.73,1.-dirt);
  float warp = (salt.r-.5)*.12;
  float support = .0;
  float age = intact ? canvasWear : 1.;
  textureWeight = hybrid ? .58 : .86;
  if(torn) {
    float splash = vCut.y + sin(vCut.x*21.) * .07 + warp;
    float water = smoothstep(.44,.88,splash);
    float tide = exp(-abs(splash-.49)*28.);
    float saltEdge = exp(-abs(splash-.68)*58.);
    diffuseColor.rgb *= 1.-.38*water+.22*tide+.14*saltEdge;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.18,.094,.043),wet*.39);
    support = .48+.29*water;
    relief += .001*spray.r;
  } else {
    vec2 uv = vCut;
    float panel = uv.y*(hybrid ? 8. : 6.);
    float seam = abs(fract(panel+.5)-.5);
    float panelWidth = fwidth(panel);
    float tape = etched(seam,.056,panelWidth);
    float gusset = min(min(uv.x,1.-uv.x)*max(.0,uv.y),.79*(1.-uv.y));
    float selvedge = etched(gusset,.016,fwidth(gusset));
    float stress = pow(max(0.,1.-min(uv.x,1.-uv.x)*2.),6.) * smoothstep(.2,.94,uv.y);
    float track = etched(abs(seam-.04),.009,panelWidth);
    float strand = fract(cloth.x*83.);
    float ticks = mix(.48,smoothstep(.12,.28,strand)*(1.-smoothstep(.62,.80,strand)),1.-smoothstep(.25,.63,fwidth(cloth.x)*83.));
    float thread = track * ticks;
    float row = floor(panel);
    float corner = (1.-smoothstep(.095,.104,uv.y))
                 + (1.-smoothstep(.08,.09,length(vec2(uv.x,1.-uv.y))))
                 + (1.-smoothstep(.105,.115,length((1.-uv)*vec2(.85,1.))));
    float seamStrength = max(selvedge,tape);
    float foot = smoothstep(.62,.99,uv.y+warp*.41);
    float rub = smoothstep(.36,.73,dirt) * smoothstep(.24,.72,stress+foot)*age;
    float exposure = .969 + .071*dies(row+8.) - rub*.102;
    // The doubled edges and boltrope patches transmit less light and hold salt.
    diffuseColor.rgb *= exposure*(1.-.10*tape-.115*selvedge+.18*thread);
    diffuseColor.rgb = mix(diffuseColor.rgb,inlayColor,clamp(.28*corner+.28*selvedge+rub*.22,0.,.68));
    // Wrinkles spread from the clew. Their pressure varies with the moving
    // cloth, fading towards the fixed head, luff and stitched reinforcements.
    float gust = uTime*2.15 - uv.x*6.5 - uv.y*1.82;
    float leech = uv.x * uv.y * (1.-uv.y) * 4.;
    float tension = .61+.23*uStormIntensity+.15*sin(gust)*leech;
    float fold = cos(panel*6.28318 + sin(cloth.x*14.)*.44 + .35*sin(gust)*leech + warp);
    vec2 clew = max(vec2(.021), (1.-uv)*vec2(uv.y,1.12));
    float reach = length(clew);
    float angle = atan(clew.x,clew.y);
    float ridge = angle*18.4 + reach*8.6 + 1.14*sin(uv.x*11.+cloth.y*8.) + .75*sin(gust)*leech;
    float gather = sin(ridge) * (.7+.3*sin(ridge*2.3)) * (1.-smoothstep(.16,.73,reach));
    float wrinkle = sin(cloth.y*83. + cloth.x*11.+ .9*sin(cloth.x*11.) + .57*sin(cloth.y*18.) + .88*leech*sin(gust*1.68));
    float weave = sin(cloth.y*121. + sin(cloth.x*7.) + salt.r*4.);
    float facing = 1.-smoothstep(.006,.046,fwidth(cloth.y));
    float wrinkleMask = min(1.,.20+stress+.62*(1.-smoothstep(.0,.4,seam)));
    float load = tension * smoothstep(.019,.08,gusset);
    relief += .0017*seamStrength + .0006*thread + .00065*corner;
    relief += load*(.0048*fold+.0071*gather+facing*(.0025*wrinkle*wrinkleMask+.00033*weave));
    support = min(.92,.61*seamStrength + .39*corner + .23*rub);
    if(hybrid) {
      // Faint diagonal scrim inside the laminate. Fade it before undersampling.
      float a = (cloth.x+cloth.y)*24., b = (cloth.x-cloth.y)*24.;
      float scrim = max(etched(abs(fract(a)-.5),.028,fwidth(a)),etched(abs(fract(b)-.5),.028,fwidth(b)));
      diffuseColor.rgb *= 1.-.14*scrim;
      roughnessFactor -= .046*scrim;
    }
  }
  float marking = texture2D(roughnessMap,cloth * vec2(5.,.39)).r;
  float rainMark = smoothstep(.64,.86,marking)*wet;
  diffuseColor.rgb *= vec3(1.) + age * (vec3(.07,.08,.09)*bleaching - vec3(.095,.125,.153)*wet
                      - vec3(.13,.19,.26)*staining - rainMark*vec3(.035,.056,.086));
  roughnessFactor -= age*(wet*.17 + rainMark*.09);
  transmissionGain = (1.-support) * (1.-wet*.26*age) * (hybrid ? .73 : .91);
`;

export const sailTransmission = /* glsl */ `
  // Single-scatter approximation for thin fabric. Weight the opposite face
  // by the actual fixture colour, angle, panel thickness and local moisture.
  #if NUM_DIR_LIGHTS > 0
    vec3 veil = vec3(0.);
    for(int lightIndex = 0; lightIndex < NUM_DIR_LIGHTS; lightIndex++) {
      vec3 source = directionalLights[lightIndex].direction;
      float back = max(0.,-dot(normal,source));
      float through = max(0.,-dot(normalize(vViewPosition),source));
      veil += directionalLights[lightIndex].color * back * (.053+.066*pow(through,4.));
    }
    outgoingLight += veil * diffuseColor.rgb * transmissionGain * vec3(1.,.965,.90);
  #endif
`;

export const metalSurface = /* glsl */ `
  bool panelMetal = part == 1.;
  bool cabinet = part == 2.;
  bool pane = part == 3.;
  bool lens = part == 4.;
  vec2 plane = vec2(vPiece.x+.74*vPiece.z, vPiece.y-.38*vPiece.z);
  plain = motif = plane * vec2(1.6,1.7);
  vec4 weather = texture2D(roughnessMap,plane * 3.4);
  vec4 fine = texture2D(roughnessMap,plane * 7.7);
  float salt = .41*fine.r + .59*weather.r;
  float pits = smoothstep(.63,.81,salt);
  float fade = smoothstep(.52,.81,weather.r);
  float scuff = max(fine.b,weather.b);
  float bead = fine.a;
  float film = smoothstep(.25,.76,weather.r+.19*fine.r);
  textureWeight = .70;
  roughnessFactor += .25*pits + .11*scuff + (weather.g-.76)*.32 - .084*film;
  metalnessFactor *= 1.-.39*pits;
  relief = .00062*(weather.r-.5) + .00046*(fine.g-.75) + .00073*bead - .00048*scuff;
  if(lens) {
    float centre = pow(max(0.,dot(normalize(vViewPosition),normalize(vNormal))),2.);
    totalEmissiveRadiance *= (.48+1.24*centre) * (.86+.24*weather.g);
    textureWeight = .11;
    relief *= .27;
  } else if(pane) {
    textureWeight = .08;
    roughnessFactor = .092+.09*film+.16*pits;
    bool sidePane = abs(vPiece.x)>.346 && vPiece.z< -1.142;
    vec2 glass = vec2(sidePane ? vPiece.z : vPiece.x, vPiece.y);
    float beadWet = texture2D(roughnessMap,glass*vec2(2.1,1.28)).a;
    float trail = saltAt(glass * vec2(8.42,.311));
    float rainMark = smoothstep(.46,.82,trail);
    float run = smoothstep(.64,.87,trail)*saltAt(glass*vec2(.72,3.25)+vec2(0.,uTime*.41));
    relief = .0002*weather.r+.0012*beadWet+.00047*rainMark + .0015*run;
    // Project the warm cabin light onto a plane behind each pane. Interior
    // shadows travel with parallax and disappear at a grazing angle.
    vec3 eye = normalize(vSight);
    float angle = abs(sidePane ? eye.x : eye.z);
    vec3 room = vPiece - eye * (.152/(.26+angle));
    float span = sidePane ? room.z+1.50 : room.x;
    float hot = exp(-length(vec2(span-.165,room.y-.856))*7.);
    float frame = 1.-smoothstep(.009,.032,abs(span+.13));
    float hatch = 1.-smoothstep(.013,.029,abs(room.y-.879));
    float shade = (1.-.73*frame)*(1.-.34*hatch);
    float toe = 1.-smoothstep(.84,1.045,vPiece.y);
    float win = (.29+.86*toe+1.32*hot)*(.16+.71*angle) * (.95+rainMark*.22+.14*run);
    if(vPiece.z<-.93)totalEmissiveRadiance += inlayColor*win*shade;
    diffuseColor.rgb *= .60+.22*rainMark+.23*toe;
  } else {
    float oxide = smoothstep(.56,.78,salt+.083*scuff) * (panelMetal ? .43 : .87);
    diffuseColor.rgb = mix(diffuseColor.rgb,inlayColor,oxide);
    diffuseColor.rgb *= .89+.21*fade+.27*scuff;
    if(cabinet) {
      // Scuffed finish exposes the metal beneath the enamel.
      float chip = smoothstep(.5,.76,scuff*.53+salt*.62);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.32,.31),chip*.86);
      metalnessFactor += .47*chip;
      roughnessFactor += .085*chip;
    }
    float line = vWaveGap + .115*(weather.r-.5) + .024*sin(vPiece.z*11.-uTime*3.);
    float wash = 1.-smoothstep(.025,.34,line);
    totalEmissiveRadiance += sprayLight(line,fine.r,wash) * (.51+1.47*diffuseColor.rgb);
    if(panelMetal && vCut.x>=2.) {
      vec2 panel = vCut - vec2(2.,0.);
      vec2 rim = .5 - abs(panel-.5);
      float corner = min(rim.x,rim.y);
      float rimAA = max(fwidth(rim.x),fwidth(rim.y));
      float lap = etched(corner,.014,rimAA);
      float roll = etched(abs(corner-.039),.019,rimAA);
      vec2 drill = (rim - vec2(.073,.126)) * vec2(1.51,1.);
      float bolt = length(drill);
      float washer = etched(bolt,.048,rimAA);
      float rivet = etched(bolt,.029,rimAA);
      float streak = etched(abs(drill.x),.017,rimAA) * smoothstep(.23,.80,panel.y);
      float grime = lap + streak * .39 * smoothstep(.33,.68,weather.r);
      diffuseColor.rgb *= .93 - .33*grime + .28*roll - .55*washer + .97*rivet;
      float score = smoothstep(.39,.83,saltAt(vec2(vPiece.z*7.,vPiece.y*.7))) * smoothstep(.12,.44,vCut.y);
      diffuseColor.rgb *= 1.03+.28*score-.23*wash;
      roughnessFactor += .10*grime - .08*roll - .10*rivet - .085*wash + .07*score;
      metalnessFactor -= .19*wash+.08*score;
      relief += .00078*score;
      relief += -.0029*(1.-smoothstep(.0,.065,corner)) + .0033*rivet - .0017*washer;
    }
  }
`;

export const ropeSurface = /* glsl */ `
  plain = motif = vCut * vec2(1.7,.16);
  float turn = vCut.x*38. + vCut.y*3.;
  float twine = (.5+.5*cos(6.283185*turn))*(1.-smoothstep(.24,.67,fwidth(turn)));
  diffuseColor.rgb *= .84+.23*twine;
  relief = .00041 * twine;
`;
