import Image from 'next/image';
import { Container } from '@/components/ui/Container';

interface Props {
  title: string;
  subtitle?: string;
  image: string;
}

export function PageHero({ title, subtitle, image }: Props) {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0">
        <Image src={image} alt="" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-sky-900/85 to-emerald-900/75" />
      </div>
      <Container className="relative py-20 sm:py-24 text-white text-center">
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight animate-fade-up">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-4 text-base sm:text-lg text-white/85 max-w-2xl mx-auto leading-relaxed animate-fade-up">
            {subtitle}
          </p>
        )}
      </Container>
    </section>
  );
}