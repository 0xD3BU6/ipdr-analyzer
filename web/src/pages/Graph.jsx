import { useOutletContext } from 'react-router-dom';
import { Panel } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import LinkGraph from '../components/LinkGraph';

export default function GraphPage() {
  const { graph } = useOutletContext();
  return (
    <>
      <PageHeader title="Link graph"
        subtitle="Subscriber, device, SIM, services, VoIP relays, NAT addresses and towers as one network." />
      <Page>
        <Panel>
          <LinkGraph data={graph} height={660} />
        </Panel>
      </Page>
    </>
  );
}
