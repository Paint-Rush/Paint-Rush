import type {CSSProperties} from 'react';

const skills: Record<string,{description:string;path:string;color:string}> = {
  ultimate_01:{description:'자기 위치에서 8방향으로 물감을 뿜어 각 방향 최대 5칸을 칠합니다. 교차로에서 넓은 영역을 한 번에 확보할 수 있습니다.',path:'M32 6v52M6 32h52M13 13l38 38M13 51l38-38M26 13l6-7 6 7',color:'#65deff'},
  ultimate_02:{description:'자기 위치를 중심으로 반지름 3칸의 일반 타일을 칠합니다. 적 영역 한가운데서 사용할수록 효과가 큽니다.',path:'M36 5 15 32h13l-5 25 27-33H35zM7 47l9-3m31 0 10 4',color:'#ff876e'},
  ultimate_03:{description:'고른 동서남북 방향으로 방패를 날립니다. 방패에 맞은 적은 6.5초 동안 움직이거나 카드를 사용할 수 없습니다.',path:'M32 8 49 15v16c0 12-9 20-17 25-8-5-17-13-17-25V15zM23 29h18m-9-9v18',color:'#a0ef86'},
  ultimate_04:{description:'모든 플레이어의 현재 위치에 폭탄을 떨어뜨립니다. 5초 뒤 폭발하며 범위 안의 적에게 피해 2를 줍니다.',path:'M32 29c-21-8-19-26-7-20 4 2 6 9 7 20 1-11 3-18 7-20 12-6 14 12-7 20zm0 0c20-10 30 4 19 10-6 3-12-3-19-10zm0 0c-20-10-30 4-19 10 6 3 12-3 19-10zm0 0v27',color:'#ffdf70'},
};
export default function UltimateDetails({id}:{id:string}) {
  const skill=skills[id];
  if(!skill)return null;
  return <div className="char-skill-details" style={{'--skill-color':skill.color} as CSSProperties}>
    <svg viewBox="0 0 64 64" aria-hidden="true"><path d={skill.path}/></svg>
    <p>{skill.description}</p>
  </div>;
}
