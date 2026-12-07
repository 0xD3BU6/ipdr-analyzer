import {
  Smartphone, Cpu, CreditCard, Globe, PhoneCall, Network, RadioTower,
} from 'lucide-react';

/**
 * Node type is carried by ICON; colour carries three semantic families.
 *
 * Six categorical hues cannot clear the all-pairs CVD and normal-vision floors
 * (validated: worst normal-vision dE 12.9, a hard fail), and a node-link diagram
 * is inherently all-pairs - any two types can land side by side. So type lives
 * on the glyph, which is unambiguous and survives greyscale printing in a
 * chargesheet, while colour groups types into three families that DO validate
 * all-pairs in both light and dark.
 */
export const FAMILY = {
  subject:  { label: 'Subject',  color: 'var(--fam-subject)' },
  endpoint: { label: 'Endpoint', color: 'var(--fam-endpoint)' },
  place:    { label: 'Place',    color: 'var(--fam-place)' },
};

export const TYPES = {
  msisdn:    { label: 'Mobile number', family: 'subject',  Icon: Smartphone },
  imei:      { label: 'Device (IMEI)', family: 'subject',  Icon: Cpu },
  imsi:      { label: 'SIM (IMSI)',    family: 'subject',  Icon: CreditCard },
  service:   { label: 'Service / app', family: 'endpoint', Icon: Globe },
  relay:     { label: 'VoIP relay',    family: 'endpoint', Icon: PhoneCall },
  public_ip: { label: 'NAT address',   family: 'endpoint', Icon: Network },
  tower:     { label: 'Cell tower',    family: 'place',    Icon: RadioTower },
};

export const TYPE_ORDER = ['msisdn', 'imei', 'imsi', 'service', 'relay', 'public_ip', 'tower'];

export const EDGE_LABEL = {
  'uses-device': 'uses device',
  'sim': 'SIM',
  'connects-to': 'connects to',
  'seen-at': 'seen at',
  'voip-relay': 'VoIP relay',
  'nat-address': 'NAT address',
  'moved-to': 'moved to',
};

/** Small inline glyph on a tinted disc - used in legends, chips and panels. */
export function NodeGlyph({ type, size = 22 }) {
  const t = TYPES[type];
  if (!t) return null;
  const { Icon } = t;
  return (
    <span style={{
      width: size, height: size, borderRadius: '50%', flex: 'none',
      background: FAMILY[t.family].color, color: '#fff',
      display: 'grid', placeItems: 'center',
    }}>
      <Icon size={size * 0.56} strokeWidth={2.2} />
    </span>
  );
}
