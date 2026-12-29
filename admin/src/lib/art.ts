/** The site serves a champion's art at /art/<kind>/<id>.webp, except these two, whose files carry a hash */
const PBE = '/art/champion-assets/19/19.1/pbe/tft-pbe-windows-rls-19.1.0-6045507-339ECD6561FD00ED/';
const ODD: Record<string, Record<'square' | 'splash', string>> = {
  DA_Locke19: { square: 'c25587103a566efd625a6706ae4ea0a2f743d16c08dd003f74d998fabcfd95e6', splash: '54ddc1522281154414f5e8739ad4cbf60c6d65e9712e1e246d3a86991a329e88' },
  DA_Taliyah19: { square: '741ad026b6de7165f7a526beaa226d7297549a9502b9e6be8011851936acc066', splash: 'b8fdbd2d8651b6966c757c70666656aafa4faa514362560390e875a996dc89b7' },
};
export const SITE = 'https://metatft.cc';
export const art = (id: string, kind: 'square' | 'splash') => `${SITE}${ODD[id] ? PBE + ODD[id][kind] : `/art/${kind}/${id}`}.webp`;
