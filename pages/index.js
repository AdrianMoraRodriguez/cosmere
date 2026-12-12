import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Loading } from '../components/ui';

export default function Home() {
  const router = useRouter();
  useEffect(() => { router.replace('/campaigns'); }, [router]);
  return <Loading text="Redirigiendo…" />;
}
