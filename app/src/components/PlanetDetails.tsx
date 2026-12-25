import React from 'react';
import { useAtlas } from '../context/AppContext';
import { ARROW_MA, plateSpeed } from '../lib/drift3d';
import { Answer, HowSure, TechDetails } from './Plain';

/** Behind the two pictures of the planet: how the movement is known, and what keeps the plates going. */
export const PlanetDetails: React.FC<{ inside: boolean }> = ({ inside }) => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const t = data.tectonics;
  const [nazca, america] = ['NZ', 'SA'].map((c) => plateSpeed(t, c));
  if (!inside)
    return (
      <>
        <Answer
          title={en ? `Why ${nazca} cm a year here and 5 cm later in the story?` : `¿Por qué ${nazca} cm por año aquí y 5 cm más adelante?`}
          lead={en ? 'Because speed depends on what you compare with.' : 'Porque la velocidad depende de con qué se compara.'}
        >
          <p>
            {en
              ? `The arrows compare every plate with the average of all plates. Nazca moves east at about ${nazca} cm a year, South America northwest at about ${america}. Later the story asks how fast the sea floor closes in on the land under our feet. That piece, the northern Andes, moves too. Against it, GPS stations give about 5 cm a year.`
              : `Las flechas comparan cada placa con el promedio de todas. Nazca va hacia el este a unos ${nazca} cm por año y Suramérica hacia el noroeste a cerca de ${america}. Más adelante la historia pregunta qué tan rápido se acerca el fondo del mar a la tierra que pisamos. Ese pedazo, los Andes del norte, también se mueve. Frente a él, las estaciones GPS dan unos 5 cm por año.`}
          </p>
        </Answer>
        <HowSure
          title={en ? 'How sure are the arrows?' : '¿Qué tan seguras son las flechas?'}
          items={en
            ? [
                ['#0F766E', 'Well known: direction and speed', 'From a published model of all plates, built mostly on the age of the sea floor. The arrows are calculated from it.'],
                ['#8A5A2B', 'Simplified: stiff plates', 'Each plate is treated as one stiff piece. Broad zones that bend and crumple, such as the Andes, are not shown.'],
                ['#0E6BA8', 'Model: the red edges of the plates', 'From a published world model of 2003. In places like the northern Andes the edge is a wide zone, not a line. The names stand where there was room for them.'],
                ['#64748B', 'Drawn for the eye', `Each arrow is as long as the way its plate covers in about ${ARROW_MA} million years. It glides so you can see the direction. Nothing moves that fast.`],
              ]
            : [
                ['#0F766E', 'Bien conocido: dirección y velocidad', 'Vienen de un modelo publicado de todas las placas, basado sobre todo en la edad del fondo del mar. Las flechas se calculan con él.'],
                ['#8A5A2B', 'Simplificado: placas rígidas', 'Cada placa se trata como una sola pieza rígida. No se muestran las zonas anchas que se doblan y se arrugan, como los Andes.'],
                ['#0E6BA8', 'Modelo: los bordes rojos de las placas', 'Vienen de un modelo mundial publicado en 2003. En lugares como los Andes del norte, el borde es una zona ancha y no una línea. Los nombres están donde había espacio.'],
                ['#64748B', 'Dibujado para el ojo', `Cada flecha mide lo que su placa recorre en unos ${ARROW_MA} millones de años. Se desliza para que veas la dirección. Nada se mueve tan rápido.`],
              ]}
        />
        <TechDetails title={en ? 'Technical details' : 'Detalles técnicos'}>
          <p>
            {en
              ? 'Turning poles of NNR-MORVEL56 (Argus, Gordon & DeMets 2011), a no-net-rotation frame. We could not open the paper and read its table from the open software MintPy. 300 points spread evenly over the Earth, each given to a plate with the outlines of PB2002 (Bird 2003). The speeds written on the globe are the average of all points on that plate. Red edges: PB2002. Continents: Natural Earth.'
              : 'Polos de rotación de NNR-MORVEL56 (Argus, Gordon y DeMets 2011), un marco sin rotación neta. No pudimos abrir el artículo y leímos su tabla en el programa abierto MintPy. Son 300 puntos repartidos por igual en la Tierra, cada uno asignado a una placa con los contornos de PB2002 (Bird 2003). Las velocidades escritas en el globo son el promedio de los puntos de esa placa. Bordes rojos: PB2002. Continentes: Natural Earth.'}
          </p>
        </TechDetails>
      </>
    );
  return (
    <>
      <div className="answers">
        <Answer
          title={en ? 'Is it the hot rock that pushes the plates, or the cold plate that pulls?' : '¿Empuja la roca caliente o jala la placa fría?'}
          lead={en ? 'Mostly the cold plate that pulls. But both belong to one circulation.' : 'Sobre todo jala la placa fría. Pero las dos son parte de una misma circulación.'}
        >
          <p>
            {en
              ? 'Older drawings often show plates riding on hot currents like boxes on a conveyor belt. Today plates are seen as the cold upper layer of the current itself. Sea floor cools and grows heavy as it ages. Where it sinks, it pulls the rest of its plate along. That is called slab pull, and many studies find it stronger than the drag of the mantle from below.'
              : 'Los dibujos antiguos muestran las placas sobre corrientes calientes, como cajas en una banda transportadora. Hoy se entiende que las placas son la capa fría de arriba de esa misma corriente. El fondo del mar se enfría y se hace pesado con la edad. Donde se hunde, jala al resto de su placa. Eso se llama tirón de la placa (slab pull), y muchos estudios lo encuentran más fuerte que el arrastre del manto desde abajo.'}
          </p>
        </Answer>
        <Answer
          title={en ? 'What else moves them?' : '¿Qué más las mueve?'}
          lead={en ? 'Some places are dragged from below, and high ridges push a little.' : 'Algunas partes son arrastradas desde abajo, y las dorsales altas empujan un poco.'}
        >
          <p>
            {en
              ? 'In one large computer study of 2019, 20 to 40 percent of the surface was dragged along by the mantle below instead of leading the way. Hot plumes that rise from deep down carry only about a tenth of the driving weight of a sinking plate, but they can weaken plates and help them break. At underwater ridges, plates part and slide off the high ground. The exact share of each force is still being studied.'
              : 'En un gran estudio por computador de 2019, entre el 20 y el 40 por ciento de la superficie era arrastrada por el manto en vez de ir adelante. Las columnas calientes que suben desde muy abajo tienen solo cerca de una décima parte de la fuerza de peso de una placa que se hunde, pero pueden debilitar las placas y ayudar a romperlas. En las dorsales submarinas las placas se separan y resbalan desde lo alto. Todavía se estudia cuánto aporta cada fuerza.'}
          </p>
        </Answer>
      </div>
      <HowSure
        title={en ? 'How sure is this picture?' : '¿Qué tan segura es esta imagen?'}
        items={en
          ? [
              ['#0F766E', 'Well supported: the layers', 'Earthquake waves have shown the size of the core and the mantle for a century. The sizes are drawn to scale, except the crust, which is drawn thicker.'],
              ['#D97706', 'Broad agreement: sinking plates pull', 'How strongly the mantle drags as well differs from study to study.'],
              ['#4F46E5', 'Drawn as an idea: the loops', 'The real flow is uneven, changes over time and is not known in this detail. We chose the course of every arrow. The sinking plate is drawn thicker than it is. We do not know from our sources how deep it reaches here.'],
              ['#64748B', 'Drawn for the eye: the speed', 'In reality the rock creeps a few centimetres a year.'],
            ]
          : [
              ['#0F766E', 'Bien respaldado: las capas', 'Las ondas de los sismos muestran desde hace un siglo el tamaño del núcleo y del manto. Están a escala, salvo la corteza, que se dibuja más gruesa.'],
              ['#D97706', 'Acuerdo amplio: las placas que se hunden jalan', 'Cuánto arrastra además el manto cambia de un estudio a otro.'],
              ['#4F46E5', 'Dibujado como idea: las vueltas', 'El flujo real es irregular, cambia con el tiempo y no se conoce con este detalle. El camino de cada flecha lo elegimos nosotros. La placa que se hunde se dibuja más gruesa de lo que es. Nuestras fuentes no dicen hasta qué profundidad llega aquí.'],
              ['#64748B', 'Dibujado para el ojo: la velocidad', 'En la realidad la roca avanza unos centímetros por año.'],
            ]}
      />
      <TechDetails title={en ? 'Technical details' : 'Detalles técnicos'}>
        <p>
          {en
            ? 'Coltice, Husson, Faccenna & Arnould (2019), Science Advances: three-dimensional models of convection in which plates form by themselves. Plates and mantle are described as a single self-organising system, with the plates as its cold boundary layer. Buoyancy flux: rarely above 10⁴ kg/s for a plume, typically 10⁵ kg/s for a slab. In the models most slabs stall below the 660 km boundary before they go deeper, which is why our plate bends there.'
            : 'Coltice, Husson, Faccenna y Arnould (2019), Science Advances: modelos tridimensionales de convección en los que las placas se forman solas. Las placas y el manto se describen como un solo sistema que se organiza a sí mismo, con las placas como su capa límite fría. Flujo de flotabilidad: rara vez más de 10⁴ kg/s para una pluma y normalmente 10⁵ kg/s para una placa que se hunde. En los modelos, la mayoría se detiene bajo el límite de 660 km antes de seguir bajando, y por eso nuestra placa se dobla ahí.'}
        </p>
      </TechDetails>
    </>
  );
};
