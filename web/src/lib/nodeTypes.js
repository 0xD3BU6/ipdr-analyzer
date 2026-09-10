/**
 * Node type is carried by SHAPE; colour carries the three semantic families.
 *
 * Six categorical hues cannot clear the all-pairs CVD/normal-vision floors
 * (validated: worst normal-vision dE 12.9, a hard fail), and a node-link diagram
 * is inherently all-pairs - any two types can land side by side. So type lives
 * on shape, which is unambiguous, and colour groups types into three families
 * that DO validate all-pairs in both modes.
 */
export const FAMILY = {
  subject:  { label: 'Subject',  color: 'var(--fam-subject)' },
  endpoint: { label: 'Endpoint', color: 'var(--fam-endpoint)' },
  place:    { label: 'Place',    color: 'var(--fam-place)' },
};

export const TYPES = {
  msisdn:    { label: 'Mobile number', family: 'subject',  shape: 'circle' },
  imei:      { label: 'Device (IMEI)', family: 'subject',  shape: 'roundRect' },
  imsi:      { label: 'SIM (IMSI)',    family: 'subject',  shape: 'diamond' },
  service:   { label: 'Service / app', family: 'endpoint', shape: 'hexagon' },
  relay:     { label: 'VoIP relay',    family: 'endpoint', shape: 'triangle' },
  public_ip: { label: 'NAT address',   family: 'endpoint', shape: 'pentagon' },
  tower:     { label: 'Cell tower',    family: 'place',    shape: 'square' },
};

export const TYPE_ORDER = ['msisdn', 'imei', 'imsi', 'service', 'relay', 'public_ip', 'tower'];

/** SVG path for a shape of "radius" r centred on the origin. */
export function shapePath(shape, r) {
  const poly = (n, rot = -Math.PI / 2) =>
    Array.from({ length: n }, (_, i) => {
      const a = rot + (i * 2 * Math.PI) / n;
      return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
    }).join(' L');

  switch (shape) {
    case 'square':    return `M${-r},${-r} L${r},${-r} L${r},${r} L${-r},${r} Z`;
    case 'roundRect': {
      const k = r * 0.34;
      return `M${-r + k},${-r} L${r - k},${-r} Q${r},${-r} ${r},${-r + k} L${r},${r - k}`
           + ` Q${r},${r} ${r - k},${r} L${-r + k},${r} Q${-r},${r} ${-r},${r - k}`
           + ` L${-r},${-r + k} Q${-r},${-r} ${-r + k},${-r} Z`;
    }
    case 'diamond':   return `M0,${-r * 1.25} L${r * 1.05},0 L0,${r * 1.25} L${-r * 1.05},0 Z`;
    case 'triangle':  return `M0,${-r * 1.2} L${r * 1.1},${r * 0.85} L${-r * 1.1},${r * 0.85} Z`;
    case 'pentagon':  return `M${poly(5)} Z`;
    case 'hexagon':   return `M${poly(6, 0)} Z`;
    default:          return null; // circle - drawn as <circle>
  }
}

export const EDGE_LABEL = {
  'uses-device': 'uses device',
  'sim': 'SIM',
  'connects-to': 'connects to',
  'seen-at': 'seen at',
  'voip-relay': 'VoIP relay',
  'nat-address': 'NAT address',
};
