import Image from 'next/image';
import { Target, Heart, Users, Award, ShieldCheck, TrendingUp } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { PageHero } from '@/components/layout/PageHero';
import { CAMPUSES } from '@/lib/config';

export const metadata = { title: 'About Us' };

export default function AboutPage() {
  return (
    <>
      <PageHero
        title="About Little Dove"
        subtitle="A Malawian company serving the University of Livingstonia community with food and housing."
        image="https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=2000"
      />

      <Section>
        <Container>
          <div className="grid gap-12 lg:grid-cols-2 items-center">
            <div className="relative aspect-[4/5] rounded-3xl overflow-hidden">
              <Image
                src="https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=1200"
                alt="Our team"
                fill
                className="object-cover"
              />
            </div>
            <div>
              <SectionHeading
                align="left"
                eyebrow="Our story"
                title="Built for students, by people who care"
              />
              <div className="mt-6 space-y-4 text-slate-600 leading-relaxed">
                <p>
                  Little Dove Investments started with a simple idea: give UNILIA students
                  food they actually enjoy and a bed that feels like home.
                </p>
                <p>
                  Today we run restaurants and cafés at both the Laws Campus in Zomba and the
                  Kaning&apos;ina Campus in Mzuzu, alongside three hostels at the Laws Campus —
                  Boys, Girls and Executive (mixed).
                </p>
                <p>
                  We hire locally, source food from Malawian farmers, and reinvest in
                  facilities so the standard keeps going up.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <SectionHeading eyebrow="Values" title="What guides us" />
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Value icon={Heart} title="Care" desc="We treat every student like family — because they are away from theirs." />
            <Value icon={ShieldCheck} title="Safety" desc="Security and hygiene are non-negotiable. Every building. Every day." />
            <Value icon={Award} title="Quality" desc="Good ingredients, well-cooked. Clean rooms, well-maintained." />
            <Value icon={Users} title="Community" desc="We hire locally and support student initiatives year-round." />
            <Value icon={Target} title="Fairness" desc="Affordable pricing. No hidden fees. Transparent always." />
            <Value icon={TrendingUp} title="Growth" desc="We reinvest to keep raising the standard at every campus." />
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <SectionHeading eyebrow="Campuses" title="Where you'll find us" />
          <div className="mt-14 grid gap-6 lg:grid-cols-2">
            {CAMPUSES.map((c, i) => (
              <div key={c.id} className="relative overflow-hidden rounded-3xl min-h-[280px] group">
                <Image
                  src={i === 0
                    ? 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1600'
                    : 'https://images.unsplash.com/photo-1562774053-701939374585?w=1600'}
                  alt={c.name} fill
                  className="object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />
                <div className="absolute inset-0 p-8 flex flex-col justify-end text-white">
                  <h3 className="text-2xl font-extrabold">{c.name}</h3>
                  <p className="text-sm text-white/80 mt-1">{c.location} · {c.tagline}</p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </Section>
    </>
  );
}

function Value({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <div className="card p-6 hover:shadow-card-hover hover:-translate-y-1">
      <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
    </div>
  );
}