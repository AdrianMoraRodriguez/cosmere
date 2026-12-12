import CampaignShell from '../../../components/CampaignShell';
import PageEditor from '../../../components/editor/PageEditor';

// Nueva página. ?carpeta=Ruta/Carpeta rellena la ruta de antemano.
export default function NewPage() {
  return (
    <CampaignShell requireDM>
      {ctx => <PageEditor ctx={ctx} mode="new" />}
    </CampaignShell>
  );
}
