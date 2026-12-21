import crypto from 'node:crypto';

let tokenCache = { accessToken: '', expiraEm: 0 };

export function estaConfiguradoDrive() {
  return Boolean(
    process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
  );
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function obterAccessToken() {
  if (!estaConfiguradoDrive()) {
    const err = new Error('Google Drive não configurado no servidor.');
    err.codigo = 'CONFIGURACAO_AUSENTE';
    throw err;
  }

  if (tokenCache.accessToken && Date.now() < tokenCache.expiraEm - 60_000) {
    return tokenCache.accessToken;
  }

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = String(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY).replace(/\\n/g, '\n');
  const agora = Math.floor(Date.now() / 1000);

  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/drive',
      aud: 'https://oauth2.googleapis.com/token',
      iat: agora,
      exp: agora + 3600,
    })
  );

  const assinatura = crypto
    .createSign('RSA-SHA256')
    .update(`${header}.${claim}`)
    .sign(privateKey);

  const assertion = `${header}.${claim}.${base64Url(assinatura)}`;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Falha ao autenticar no Google Drive (${resp.status}): ${txt}`);
  }

  const json = await resp.json();
  tokenCache = {
    accessToken: json.access_token,
    expiraEm: Date.now() + Number(json.expires_in || 3600) * 1000,
  };
  return tokenCache.accessToken;
}

async function encontrarOuCriarSubpasta(nome, parentId, token) {
  const nomeEsc = String(nome).replace(/'/g, "\\'");
  const q = `name='${nomeEsc}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const buscaUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const respBusca = await fetch(buscaUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respBusca.ok) {
    throw new Error(`Erro ao consultar pasta "${nome}" no Drive (${respBusca.status}).`);
  }
  const dadosBusca = await respBusca.json();
  if (dadosBusca.files?.[0]?.id) {
    return dadosBusca.files[0].id;
  }

  const respCriar = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: nome,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  if (!respCriar.ok) {
    throw new Error(`Erro ao criar pasta "${nome}" no Drive (${respCriar.status}).`);
  }
  const criada = await respCriar.json();
  return criada.id;
}

export async function garantirHierarquiaPastas(pastas) {
  const token = await obterAccessToken();
  let atualId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  // Ignora o segmento raiz textual ('UEFS-Tools-Materiais') pois atualId já é a pasta raiz
  const segmentos = pastas[0] === 'UEFS-Tools-Materiais' ? pastas.slice(1) : pastas;
  for (const seg of segmentos) {
    atualId = await encontrarOuCriarSubpasta(seg, atualId, token);
  }
  return { folderId: atualId, token };
}

export async function enviarArquivoDrive({ pastas, nomeArquivo, mimeType, buffer }) {
  const { folderId, token } = await garantirHierarquiaPastas(pastas);
  const boundary = `uefs_tools_${Date.now().toString(36)}`;

  const metadata = JSON.stringify({
    name: nomeArquivo,
    parents: [folderId],
  });

  const parteMeta = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`
  );
  const parteArqCab = Buffer.from(
    `--${boundary}\r\nContent-Type: ${mimeType || 'application/octet-stream'}\r\n\r\n`
  );
  const fim = Buffer.from(`\r\n--${boundary}--`);
  const corpo = Buffer.concat([parteMeta, parteArqCab, buffer, fim]);

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,webContentLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: corpo,
    }
  );

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Falha ao enviar arquivo ao Drive (${resp.status}): ${txt}`);
  }

  const criado = await resp.json();
  const id = criado.id;
  return {
    drive_file_id: id,
    url_visualizacao: criado.webViewLink || `https://drive.google.com/file/d/${id}/view`,
    url_download: criado.webContentLink || `https://drive.google.com/uc?export=download&id=${id}`,
  };
}

export async function moverArquivoDrive({ driveFileId, pastasDestino, novoNome }) {
  const { folderId: destinoId, token } = await garantirHierarquiaPastas(pastasDestino);
  const metaResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=parents&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!metaResp.ok) {
    throw new Error(`Erro ao consultar pais do arquivo no Drive (${metaResp.status}).`);
  }
  const meta = await metaResp.json();
  const removeParents = (meta.parents ?? []).filter((p) => p !== destinoId).join(',');

  const params = new URLSearchParams({
    addParents: destinoId,
    supportsAllDrives: 'true',
  });
  if (removeParents) params.set('removeParents', removeParents);

  const patchResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: novoNome ? JSON.stringify({ name: novoNome }) : '{}',
    }
  );

  if (!patchResp.ok) {
    const txt = await patchResp.text().catch(() => '');
    throw new Error(`Falha ao mover arquivo no Drive (${patchResp.status}): ${txt}`);
  }
  return true;
}
