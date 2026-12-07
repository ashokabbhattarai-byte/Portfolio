import { getProfile } from '@/lib/content';
import { Magnetic } from '@/components/motion/magnetic';
import { DynamicResumeLink } from './dynamic-resume-link';
export async function ResumeLinks() {
  const profile = await getProfile();
  return (
    <div className="resume-links">
      <Magnetic>
        <DynamicResumeLink
          className="pill"
          initialHref={profile.resume}
          target="_blank"
          rel="noreferrer"
        >
          View Resume <span>↗</span>
        </DynamicResumeLink>
      </Magnetic>
      <Magnetic>
        <DynamicResumeLink
          className="text-link"
          initialHref={profile.resume}
          download="Ashok-Bhattarai-Resume.pdf"
        >
          Download PDF ↓
        </DynamicResumeLink>
      </Magnetic>
    </div>
  );
}
