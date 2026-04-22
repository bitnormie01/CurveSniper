import { Composition } from 'remotion';
import { MyComposition } from './Composition'; // Make sure this matches the export name in your Composition.tsx file
import './style.css'; // Add tailwind if you configured it, otherwise remove this line

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CurveSniperDemo"
        component={MyComposition}
        durationInFrames={4110} // 137 seconds * 30 fps
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};