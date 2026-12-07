import { useOutletContext } from 'react-router-dom';
import { Panel } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import CaseMap from '../components/CaseMap';

export default function MapPage() {
  const { map, caseId } = useOutletContext();
  return (
    <>
      <PageHeader title="Movement"
        subtitle="Tower positions, the chronological trail, and where each call was placed. Draw a circle to ask whether the target was there." />
      <Page>
        <Panel>
          <CaseMap data={map} caseId={caseId} />
        </Panel>
      </Page>
    </>
  );
}
