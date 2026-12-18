import type { DelimiterOption, TriageProfile } from './triage-engine';

export interface TriageSamplePreset {
  id: string;
  label: string;
  description: string;
  profile: TriageProfile;
  delimiter: DelimiterOption;
  csvText: string;
}

export const TRIAGE_SAMPLE_PRESETS: TriageSamplePreset[] = [
  {
    id: 'shopify-crm-import',
    label: 'CRM & Shopify import',
    description: 'Ambiguous DD/MM vs MM/DD dates, Excel-mangled SKUs, missing country codes, and email collisions',
    profile: 'crm',
    delimiter: 'auto',
    csvText: [
      'customer_id,order_date,sku,email,phone,total_amount',
      '00142,04/05/2026,1.23E+11,alice@example.com,+1-415-555-0192,149.50',
      '142,07/09/2026,SKU-90812,Alice@Example.com ,4155550192,149.50',
      '00143,11/12/2026,SKU-90813 ,bob.smith@acme.co,+44 20 7946 0958,89.00',
      '00144,03/02/2026,9.8765E+12,carol@invalid-domain,555-0144,"1.299,00"',
      '00145,06/08/2026,SKU-90815,dave@acme.co,+1-212-555-0188,#N/A',
      '00146,01/10/2026,SKU-90816,eve@acme.co,+1-312-555-0149,=CMD|\'/C calc\'!A0',
    ].join('\n'),
  },
  {
    id: 'hr-lookup-join',
    label: 'Lookup & join keys',
    description: 'Leading-zero ID drift, trailing spaces, zero-width characters, mixed date conventions, and null sentinels',
    profile: 'join',
    delimiter: 'auto',
    csvText: [
      'employee_id,full_name,hire_date,department,badge_code,status',
      '00123,Maya Lin,28/02/2025,Engineering,ENG-001,active',
      '123,Maya Lin,03/19/2025,Engineering,ENG-001 ,active',
      '00124,JosÃ© Garcia,14/06/2025,Operations,OPS-014,N/A',
      '00125,Priya Nair,05/07/2025,Finance,FIN-009,null',
      '00126,Alex Kim\u200B,2025-08-12,Engineering,ENG-002,#VALUE!',
      '00127,Samira Patel,09/11/2025,Support,SUP-041,',
    ].join('\n'),
  },
  {
    id: 'ai-rag-catalog',
    label: 'AI / RAG TSV catalog',
    description: 'Tab-delimited export with duplicate headers, jagged row fields, mojibake, and spreadsheet errors',
    profile: 'ai',
    delimiter: 'auto',
    csvText: [
      'doc_id\ttitle\tupdated_at\tcategory\tconfidence\tcategory',
      'DOC-101\tQ4 Latency Postmortem\t04/06/2026\tinfra\t0.94\tinfrastructure',
      'DOC-102\tCache Invalidation Guide\t08/09/2026\tinfra\tTBD\tinfrastructure',
      'DOC-103\tAuth Token Migration\t10/11/2026\tsecurity\t0.88\tsec',
      'DOC-104\tMÃ¼nchen Edge Rollout\t02/03/2026\tops\t#REF!\tops',
      'DOC-105\tBroken Row Extra Tab\t12/05/2026\tinfra\t0.91\tinfrastructure\textra_cell',
    ].join('\n'),
  },
];
