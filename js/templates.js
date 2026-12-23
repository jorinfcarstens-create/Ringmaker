// Startvorlagen für „Neuer Ring“.
const TRIO = { form: 'band', profile: 'd', crown: 0.75, width: 2, thickness: 1.6, material: 'silver', stones: 'solo', stoneCut: 'point', stoneColor: 'morganite', setting: 'bezel', wall: 0.6, collar: 0.4, cupHigh: true };

export const TEMPLATES = [
  { group: 'Mit Stein', items: [
    { id: 'oval', name: 'Stapelring Oval', params: { ...TRIO, stoneShape: 'oval', stoneL: 6, stoneW: 4, stoneAngle: 90 } },
    { id: 'tropfen', name: 'Stapelring Tropfen', params: { ...TRIO, stoneShape: 'pear', stoneL: 7, stoneW: 5, stoneAngle: 180 } },
    { id: 'mondstein', name: 'Mondstein mit Ranken', params: { form: 'taper', profile: 'flat', crown: 0.2, width: 4, taperWidth: 13, thickness: 1.3, taperThickness: 1.5, pierce: 'scrolls', pierceSpan: 200, pierceWire: 0.9, pierceRim: 1.1, stones: 'solo', stoneShape: 'oval', stoneL: 10, stoneW: 8, stoneCut: 'cab', stoneColor: 'moonstone', setting: 'bezel', wall: 0.7, collar: 1, material: 'silver', patina: 0.5 } },
    { id: 'solitaer', name: 'Solitär', params: { form: 'taper', profile: 'd', width: 2, thickness: 1.7, taperWidth: 3, taperThickness: 2.2, stones: 'solo', stoneShape: 'round', stoneL: 6, stoneW: 6, stoneCut: 'point', stoneColor: 'crystal', setting: 'cone', taper: 0.35, collar: 2, wall: 0.6, material: 'white' } },
    { id: 'memoire', name: 'Steinreihe', params: { form: 'band', profile: 'flat', width: 4, thickness: 2.4, stones: 'row', stoneCount: 7, stoneShape: 'round', stoneL: 2, stoneW: 2, setting: 'flush', stoneColor: 'sapphire', material: 'gold' } },
  ] },
  { group: 'Bänder', items: [
    { id: 'reif', name: 'Schlichter Reif', params: { form: 'band', profile: 'd', width: 4, thickness: 1.7, material: 'gold' } },
    { id: 'kordelrand', name: 'Breites Band mit Kordelrand', params: { form: 'band', profile: 'd', crown: 0.7, width: 12, thickness: 2, trim: 'ropewire', trimWire: 1, material: 'silver', patina: 0.7 } },
    { id: 'hammer', name: 'Gehämmertes Band', params: { form: 'band', profile: 'flat', width: 6, thickness: 1.8, pattern: 'hammered', patternDepth: 0.22, material: 'silver', finish: 'satin' } },
    { id: 'blattranke', name: 'Blattranke', params: { form: 'band', profile: 'flat', width: 9, thickness: 1.6, pierce: 'leaves', pierceSpan: 360, pierceWire: 0.9, pierceRim: 1, material: 'gold' } },
    { id: 'welle', name: 'Wellenring', params: { form: 'band', profile: 'd', width: 2.4, thickness: 1.7, path: 'wave', waveAmp: 1.2, waveCount: 5, material: 'rose' } },
    { id: 'vspitze', name: 'V-Ring', params: { form: 'band', profile: 'd', width: 2.4, thickness: 1.7, path: 'vee', veeDepth: 3.5, material: 'gold' } },
  ] },
  { group: 'Siegel und Besonderes', items: [
    { id: 'kantig', name: 'Kantiger Siegelring', params: { form: 'slab', profile: 'd', width: 5, thickness: 1.8, faceAlong: 7, slabH: 1.4, bevel: 'chamfer', bevelSize: 0.6, material: 'silver' } },
    { id: 'siegel', name: 'Siegelring mit Initiale', params: { form: 'signet', faceShape: 'oval', width: 4.5, thickness: 1.8, faceAcross: 14, faceAlong: 11.5, headHeight: 3.6, textTable: 'V', textDepth: 0.35, material: 'gold' } },
    { id: 'kuppel', name: 'Kuppelring', params: { form: 'bombe', width: 4, thickness: 1.8, faceAcross: 15, faceAlong: 13, headHeight: 4.5, material: 'gold' } },
    { id: 'spirale', name: 'Spiralring', params: { form: 'band', profile: 'round', width: 2.2, thickness: 2.2, closure: 'spiral', turns: 2.3, spiralPitch: 0.5, endStyle: 'ball', material: 'silver' } },
    { id: 'gedreht', name: 'Gedrehter Reif', params: { form: 'band', profile: 'cushion', width: 2.6, thickness: 2.6, twist: 8, material: 'gold' } },
  ] },
];
export const findTemplate = (id) => TEMPLATES.flatMap((g) => g.items).find((t) => t.id === id);
