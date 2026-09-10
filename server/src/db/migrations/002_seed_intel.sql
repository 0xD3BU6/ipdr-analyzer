-- Port intelligence -------------------------------------------------
INSERT INTO port_intel (port, service, category, is_voip, notes) VALUES
  (53,   'DNS',            'Infrastructure', false, 'Name resolution. High volume = normal; treat as noise but count it.'),
  (443,  'HTTPS / QUIC',   'Web',            false, 'Bulk of modern traffic.'),
  (80,   'HTTP',           'Web',            false, NULL),
  (123,  'NTP',            'Infrastructure', false, 'Clock sync.'),
  (993,  'IMAPS',          'Email',          false, 'Mail client sync.'),
  (995,  'POP3S',          'Email',          false, NULL),
  (587,  'SMTP submission','Email',          false, NULL),
  (3478, 'STUN / TURN',    'VoIP',           true,  'NAT traversal for WhatsApp/Messenger/Signal voice+video. Strongest VoIP indicator in IPDR.'),
  (3479, 'STUN / TURN alt','VoIP',           true,  NULL),
  (5349, 'STUN over TLS',  'VoIP',           true,  NULL),
  (5222, 'XMPP',           'Messaging',      false, 'WhatsApp chat channel.'),
  (5223, 'XMPP over TLS',  'Messaging',      false, 'Apple APNs / WhatsApp.'),
  (5228, 'Google FCM',     'Messaging',      false, 'Android push.'),
  (5242, 'Telegram MTProto','Messaging',     false, NULL),
  (4244, 'WhatsApp alt',   'Messaging',      false, NULL),
  (1194, 'OpenVPN',        'VPN & Proxy',    false, 'VPN use - high investigative signal.'),
  (51820,'WireGuard',      'VPN & Proxy',    false, 'VPN use - high investigative signal.'),
  (1723, 'PPTP',           'VPN & Proxy',    false, NULL),
  (500,  'IKE / IPsec',    'VPN & Proxy',    false, NULL),
  (4500, 'IPsec NAT-T',    'VPN & Proxy',    false, NULL),
  (9001, 'Tor ORPort',     'Anonymity',      false, 'Tor relay - high investigative signal.'),
  (8333, 'Bitcoin P2P',    'Cryptocurrency', false, 'High investigative signal.'),
  (30303,'Ethereum P2P',   'Cryptocurrency', false, NULL),
  (22,   'SSH',            'Remote Access',  false, NULL),
  (3389, 'RDP',            'Remote Access',  false, NULL)
ON CONFLICT (port) DO NOTHING;

-- IP intelligence ---------------------------------------------------
-- Seeded from published provider ranges. Officer-added rows use source='officer'
-- and win over seed rows at query time (see enrich/resolve.js).
INSERT INTO ip_intel (network, org, app, category, country, source) VALUES
  -- Apple
  ('17.0.0.0/8',        'Apple',     'iCloud / APNs / iMessage', 'Cloud & Push',   'US', 'seed'),
  ('2620:149::/32',     'Apple',     'Apple Services',           'Cloud & Push',   'US', 'seed'),
  -- Meta
  ('57.144.0.0/14',     'Meta',      'WhatsApp / Facebook',      'Social Media',   'US', 'seed'),
  ('163.70.128.0/17',   'Meta',      'WhatsApp',                 'Social Media',   'US', 'seed'),
  ('157.240.0.0/16',    'Meta',      'Facebook / Instagram',     'Social Media',   'US', 'seed'),
  ('31.13.24.0/21',     'Meta',      'Facebook',                 'Social Media',   'US', 'seed'),
  ('31.13.64.0/18',     'Meta',      'Facebook / Instagram',     'Social Media',   'US', 'seed'),
  ('129.134.0.0/16',    'Meta',      'Meta Services',            'Social Media',   'US', 'seed'),
  ('2a03:2880::/32',    'Meta',      'WhatsApp / Facebook',      'Social Media',   'US', 'seed'),
  -- Google
  ('142.250.0.0/15',    'Google',    'Google Services',          'Web',            'US', 'seed'),
  ('172.217.0.0/16',    'Google',    'Google Services',          'Web',            'US', 'seed'),
  ('216.58.192.0/19',   'Google',    'Google Services',          'Web',            'US', 'seed'),
  ('35.186.0.0/16',     'Google',    'Google Cloud LB',          'Cloud & Push',   'US', 'seed'),
  ('35.190.0.0/17',     'Google',    'Google Cloud LB',          'Cloud & Push',   'US', 'seed'),
  ('35.244.0.0/16',     'Google',    'Google Cloud LB',          'Cloud & Push',   'US', 'seed'),
  ('2404:6800::/32',    'Google',    'Google Services',          'Web',            'US', 'seed'),
  ('2600:1901::/32',    'Google',    'Google Cloud',             'Cloud & Push',   'US', 'seed'),
  -- Amazon
  ('3.160.0.0/12',      'Amazon',    'CloudFront CDN',           'CDN',            'US', 'seed'),
  ('13.32.0.0/15',      'Amazon',    'CloudFront CDN',           'CDN',            'US', 'seed'),
  ('35.154.0.0/16',     'Amazon',    'AWS ap-south-1 (Mumbai)',  'Cloud & Push',   'IN', 'seed'),
  ('13.126.0.0/15',     'Amazon',    'AWS ap-south-1 (Mumbai)',  'Cloud & Push',   'IN', 'seed'),
  -- Akamai / Cloudflare / Microsoft
  ('2600:140f::/32',    'Akamai',    'Akamai CDN',               'CDN',            'US', 'seed'),
  ('104.16.0.0/12',     'Cloudflare','Cloudflare CDN',           'CDN',            'US', 'seed'),
  ('1.1.1.1/32',        'Cloudflare','Cloudflare DNS',           'Infrastructure', 'US', 'seed'),
  ('8.8.8.8/32',        'Google',    'Google Public DNS',        'Infrastructure', 'US', 'seed'),
  ('8.8.4.4/32',        'Google',    'Google Public DNS',        'Infrastructure', 'US', 'seed'),
  ('13.107.0.0/16',     'Microsoft', 'Microsoft Services',       'Cloud & Push',   'US', 'seed'),
  -- Telegram
  ('91.108.4.0/22',     'Telegram',  'Telegram',                 'Messaging',      'GB', 'seed'),
  ('149.154.160.0/20',  'Telegram',  'Telegram',                 'Messaging',      'GB', 'seed'),
  ('2001:b28:f23d::/48','Telegram',  'Telegram',                 'Messaging',      'GB', 'seed'),
  -- Indian carriers (source side / carrier DNS + CDN caches)
  ('2401:4900:50::/48', 'Bharti Airtel', 'Airtel DNS Resolver',  'Infrastructure', 'IN', 'seed'),
  ('2401:4900::/32',    'Bharti Airtel', 'Airtel Network',       'Infrastructure', 'IN', 'seed'),
  ('117.96.0.0/12',     'Bharti Airtel', 'Airtel Network / Cache','Infrastructure','IN', 'seed'),
  ('106.192.0.0/10',    'Bharti Airtel', 'Airtel Network',       'Infrastructure', 'IN', 'seed'),
  ('2403:300::/32',     'Bharti Airtel', 'Airtel Network',       'Infrastructure', 'IN', 'seed'),
  ('2405:200::/32',     'Reliance Jio',  'Jio Network',          'Infrastructure', 'IN', 'seed'),
  -- CGNAT / private source space (never a real destination)
  ('100.64.0.0/10',     'CGNAT',     'Carrier-Grade NAT pool',   'Infrastructure', NULL,'seed'),
  ('10.0.0.0/8',        'Private',   'RFC1918',                  'Infrastructure', NULL,'seed'),
  ('172.16.0.0/12',     'Private',   'RFC1918',                  'Infrastructure', NULL,'seed'),
  ('192.168.0.0/16',    'Private',   'RFC1918',                  'Infrastructure', NULL,'seed')
ON CONFLICT (network, source) DO NOTHING;
