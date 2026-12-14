import { useRef, useState } from 'react';
import api from './api';

async function reportErrorMessage(data) {
  const fallback = 'No se pudo descargar el reporte. Inténtelo de nuevo.';
  try {
    const body = data instanceof Blob ? JSON.parse(await data.text()) : data;
    return typeof body?.message === 'string' && body.message.trim() || fallback;
  } catch {
    return fallback;
  }
}

export default function useReportDownload(path, filename) {
  const pending = useRef(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState('');

  const downloadReport = async () => {
    if (pending.current) return;
    pending.current = true;
    setGeneratingReport(true);
    setReportError('');

    try {
      const { data } = await api.get(path, { responseType: 'blob' });
      if (!data?.size || !data.type.startsWith('application/pdf')) {
        setReportError(await reportErrorMessage(data));
        return;
      }

      const link = document.createElement('a');
      const url = URL.createObjectURL(data);
      try {
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err) {
      setReportError(await reportErrorMessage(err.response?.data));
    } finally {
      pending.current = false;
      setGeneratingReport(false);
    }
  };

  return { generatingReport, reportError, downloadReport };
}
