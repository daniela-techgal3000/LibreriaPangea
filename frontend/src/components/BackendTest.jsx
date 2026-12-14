
import { useEffect, useState } from 'react';

function BackendTest() {
  const [message, setMessage] = useState('Connecting...');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then(response => {
        if (!response.ok) {
          throw new Error('Backend request failed');
        }

        return response.json();
      })
      .then(data => {
        setMessage(data.message);
        setError(false);
      })
      .catch(err => {
        console.error(err);
        setMessage('Backend connection failed');
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div className="p-4 text-center">
      <h2 className="text-xl font-bold">
        Backend Connection Test
      </h2>

      <p className={
        error ? 'text-red-600' : 'text-green-600'
      }>
        {loading ? 'Connecting...' : message}
      </p>
    </div>
  );
}

export default BackendTest;
