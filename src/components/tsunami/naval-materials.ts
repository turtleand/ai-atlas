import * as THREE from 'three';
import { marineTextures } from './marine-textures';
import { waveHeightGLSL } from './wave-field';
import {
  albedo,
  commonBody,
  fields,
  metalSurface,
  ropeSurface,
  sailSurface,
  sailTransmission,
  surfaceNormal,
  timberContact,
  woodSurface,
} from './shipyard-shaders';

// Reflectances at rest. Lighting, reflections and weather belong to the scene.
const finish = {
  // Tarred strakes, waxed sail cloth and stainless fittings
  plank: '#927556',
  deck: '#a5825e',
  paint: '#475765',
  trim: '#8d674a',
  tar: '#302b27',
  canvas: '#e3e5dd',
  edge: '#75858e',
  laminate: '#dee5e9',
  cord: '#9b8d73',
  fastener: '#a5b1b7',
  alloy: '#adbeca',
  oxide: '#65594c',
  enamel: '#30383e',
  window: '#203336',
  cabin: '#c46928',
  lamp: 4.2,
  // Linear reflectance of the water on wet timber and salt-streaked fittings.
  seaBounce: new THREE.Color(0.021, 0.039, 0.075),
};

const coating = {
  timber: { code: woodSurface, normal: 0.46 },
  cloth: { code: sailSurface, normal: 0.34 },
  alloy: { code: metalSurface, normal: 0.59 },
  rope: { code: ropeSurface, normal: 0.32 },
};

export function navalMaterials(tier: 1 | 2 | 3, weather = { time: { value: 0 }, intensity: { value: 1 } }) {
  const maps = marineTextures();
  const make = (
    name: string,
    layer: keyof typeof coating,
    part: number,
    color: string,
    roughness: number,
    metalness = 0,
    inlay = finish.paint,
    options: THREE.MeshStandardMaterialParameters = {},
  ) => {
    const { code, normal } = coating[layer];
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...maps[layer === 'rope' ? 'cloth' : layer],
      normalScale: new THREE.Vector2(normal, normal),
      ...options,
    });
    material.name = name;
    const shade = new THREE.Color(inlay);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = weather.time;
      shader.uniforms.uStormIntensity = weather.intensity;
      shader.uniforms.seaBounce = { value: finish.seaBounce };
      shader.uniforms.part = { value: part };
      shader.uniforms.vessel = { value: tier };
      if (layer === 'cloth') shader.uniforms.canvasWear = { value: part === 1 ? 1 : tier === 3 ? 0.21 : 0.55 };
      shader.uniforms.inlayColor = { value: shade };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vPiece;
          varying vec2 vCut;
          varying vec3 vSight;
          varying float vWaveGap;
          uniform float uTime;
          uniform float uStormIntensity;
          const float uCalmRadius = 0.;
          ${waveHeightGLSL}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPiece=position;
          vCut=uv;
          vec3 surfaceSite=(modelMatrix*vec4(position,1.)).xyz;
          vWaveGap=surfaceSite.y-waveHeight(surfaceSite.xz);
          vSight=(cameraPosition-surfaceSite)*mat3(modelMatrix);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <roughnessmap_pars_fragment>', '#include <roughnessmap_pars_fragment>\n' + fields)
        .replace('#include <map_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;')
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor = metalness;\n' + commonBody + code + albedo,
        )
        .replace('#include <normal_fragment_maps>', surfaceNormal)
        .replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\n' + (layer === 'timber' ? timberContact : ''),
        )
        .replace(
          '#include <opaque_fragment>',
          (layer === 'cloth' ? sailTransmission : '') + '\n#include <opaque_fragment>',
        );
    };
    // Different pieces of the same substance share the shader. Flags and
    // tints are per material so no mesh-specific lighting variants are needed.
    material.customProgramCacheKey = () => 'shipyard-v1-' + layer;
    return material;
  };
  const canvas = { side: THREE.DoubleSide, vertexColors: true };
  return {
    deck: make('weathered-oak', 'timber', 1, finish.deck, 0.6),
    hull: make('weathered-oak', 'timber', 2, finish.plank, 0.48),
    wreck: make('weathered-oak', 'timber', 3, '#967d62', 0.74),
    wood: make('weathered-oak', 'timber', 0, tier === 1 ? '#897665' : finish.plank, 0.55),
    trim: make('oiled-teak', 'timber', 0, finish.trim, 0.42),
    dark: make('wet-timber', 'timber', 0, finish.tar, 0.49),
    end: make('exposed-endgrain', 'timber', 4, '#d9af78', 0.87),
    cloth: make('woven-canvas', 'cloth', 0, finish.canvas, 0.86, 0, finish.edge, canvas),
    techCloth: make('laminated-canvas', 'cloth', 0, finish.laminate, 0.69, 0.028, finish.edge, canvas),
    torn: make('salt-stained-torn-canvas', 'cloth', 1, '#bcaa8c', 0.86, 0, finish.edge, {
      side: THREE.DoubleSide,
    }),
    rope: make('hemp-and-seams', 'rope', 0, finish.cord, 0.87),
    hardware: make('marine-fittings', 'alloy', 0, finish.fastener, 0.39, 0.74, finish.oxide),
    chrome: make('brushed-nickel', 'alloy', 1, finish.alloy, 0.34, 0.7, finish.oxide),
    frame: make('graphite-structure', 'alloy', 2, finish.enamel, 0.46, 0.36, finish.oxide),
    glass: make('storm-glass', 'alloy', 3, finish.window, 0.13, 0.31, finish.cabin),
    energy: make('inset-circuit', 'alloy', 4, '#4d7172', 0.29, 0.27, finish.oxide, {
      emissive: '#5cd2c6',
      emissiveIntensity: 1.3,
    }),
    lamp: make('lantern-glass', 'alloy', 4, '#ebb564', 0.19, 0.08, finish.oxide, {
      emissive: '#ffad51',
      emissiveIntensity: finish.lamp,
    }),
  };
}

export type NavalMaterials = ReturnType<typeof navalMaterials>;
