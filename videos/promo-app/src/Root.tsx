import { Composition } from 'remotion';
import { DURACION, PromoApp } from './PromoApp';
import { DURACION_TUTORIAL, TutorialProducto } from './tutorial/TutorialProducto';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="PromoApp"
      component={PromoApp}
      durationInFrames={DURACION}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ conMusica: true }}
    />
    <Composition
      id="TutorialProducto"
      component={TutorialProducto}
      durationInFrames={DURACION_TUTORIAL}
      fps={30}
      width={1920}
      height={1080}
    />
  </>
);
