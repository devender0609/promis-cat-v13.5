"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import jsPDF from "jspdf";
import "chart.js/auto";

/** DISCLAIMER
 * This build implements a local, generic IRT Graded Response Model (GRM) engine.
 * It uses clinic-authored item texts and synthetic (plausible) calibration parameters
 * to deliver CAT-like behavior. It does NOT use or reproduce proprietary PROMIS parameters.
 * T-scores are on the same metric (mean 50, SD 10) via T=50+10*theta but are approximate.
 */

/** Domains **/
const domains = [
  "Physical Function",
  "Pain Interference",
  "Fatigue",
  "Anxiety",
  "Depression",
  "Ability to Participate in Social Roles",
];

/** Item banks: each item has: prompt, a (discrimination), b (thresholds for 5 categories => 4 thresholds) */
function bankFor(domain){
  // Plausible calibrations (not PROMIS). a in [0.8,2.2]; thresholds spaced -2..2
  const mk = (prompt, a, b)=>({ prompt, a, b });
  switch(domain){
    case "Physical Function":
      return [
        mk("Are you able to walk briskly outdoors?", 1.6, [-1.6,-0.8,0.2,1.2]),
        mk("Can you climb one flight of stairs without resting?", 1.8, [-1.4,-0.6,0.4,1.3]),
        mk("Can you carry a heavy grocery bag?", 1.4, [-1.2,-0.4,0.6,1.6]),
        mk("Can you stand for 30 minutes?", 1.1, [-1.0,-0.2,0.8,1.7]),
        mk("Can you bend to pick up a small object from the floor?", 1.2, [-1.3,-0.5,0.5,1.5]),
        mk("Are you able to get in and out of a car?", 1.0, [-1.8,-0.9,0.2,1.1]),
        mk("Are you able to reach overhead?", 0.9, [-1.5,-0.7,0.3,1.4]),
        mk("Can you lift 10 pounds to shoulder height?", 1.5, [-1.1,-0.3,0.7,1.7])
      ];
    case "Pain Interference":
      return [
        mk("In the past 7 days, pain made it hard to do your usual activities.", 1.7, [-1.8,-0.8,0.2,1.2]),
        mk("Pain kept you from standing for long.", 1.5, [-1.6,-0.7,0.3,1.3]),
        mk("Pain interfered with enjoying social activities.", 1.6, [-1.4,-0.6,0.4,1.4]),
        mk("Pain made it hard to concentrate.", 1.3, [-1.2,-0.4,0.6,1.6]),
        mk("Pain disrupted your sleep.", 1.2, [-1.0,0.0,0.9,1.8]),
        mk("Pain affected your mood.", 1.0, [-1.3,-0.3,0.7,1.7]),
        mk("Because of pain, you limited time with others.", 1.4, [-1.5,-0.5,0.5,1.5]),
        mk("Pain made it hard to work around the home.", 1.8, [-1.7,-0.9,0.1,1.1])
      ];
    case "Fatigue":
      return [
        mk("I felt unusually tired.", 1.5, [-1.8,-0.8,0.2,1.2]),
        mk("I had trouble starting things because I was tired.", 1.6, [-1.6,-0.7,0.3,1.3]),
        mk("I felt exhausted.", 1.8, [-1.4,-0.6,0.4,1.4]),
        mk("I felt tired even after resting.", 1.3, [-1.2,-0.4,0.6,1.6]),
        mk("I was too tired to enjoy things I like.", 1.2, [-1.0,0.0,0.9,1.8]),
        mk("I needed to nap during the day.", 1.0, [-1.3,-0.3,0.7,1.7]),
        mk("I felt physically drained.", 1.4, [-1.5,-0.5,0.5,1.5]),
        mk("I lacked energy.", 1.7, [-1.7,-0.9,0.1,1.1])
      ];
    case "Anxiety":
      return [
        mk("I felt nervous.", 1.6, [-1.6,-0.7,0.3,1.3]),
        mk("I had difficulty relaxing.", 1.5, [-1.4,-0.6,0.4,1.4]),
        mk("I felt fearful.", 1.7, [-1.8,-0.8,0.2,1.2]),
        mk("I worried about many things.", 1.4, [-1.2,-0.4,0.6,1.6]),
        mk("I felt uneasy.", 1.1, [-1.0,0.0,0.9,1.8]),
        mk("I felt tense.", 1.2, [-1.3,-0.3,0.7,1.7]),
        mk("I had sudden feelings of panic.", 1.8, [-1.7,-0.9,0.1,1.1]),
        mk("I felt on edge.", 1.3, [-1.5,-0.5,0.5,1.5])
      ];
    case "Depression":
      return [
        mk("I felt sad.", 1.7, [-1.7,-0.8,0.2,1.2]),
        mk("I had trouble enjoying things.", 1.6, [-1.6,-0.7,0.3,1.3]),
        mk("I felt hopeless.", 1.9, [-1.4,-0.5,0.5,1.4]),
        mk("I felt like a failure.", 1.5, [-1.2,-0.4,0.6,1.6]),
        mk("I felt worthless.", 1.4, [-1.0,0.0,0.9,1.8]),
        mk("I felt disappointed in myself.", 1.1, [-1.3,-0.3,0.7,1.7]),
        mk("I felt lonely.", 1.2, [-1.5,-0.5,0.5,1.5]),
        mk("I had little interest in doing things.", 1.8, [-1.7,-0.9,0.1,1.1])
      ];
    case "Ability to Participate in Social Roles":
      return [
        mk("I was able to do my usual work.", 1.4, [-1.6,-0.7,0.3,1.4]),
        mk("I could participate in social activities.", 1.6, [-1.5,-0.6,0.4,1.5]),
        mk("I fulfilled my family responsibilities.", 1.3, [-1.3,-0.4,0.6,1.6]),
        mk("I maintained friendships.", 1.0, [-1.1,-0.3,0.7,1.7]),
        mk("I was satisfied with my social roles.", 1.2, [-1.4,-0.5,0.5,1.5]),
        mk("I could spend time with friends.", 1.1, [-1.2,-0.4,0.6,1.6]),
        mk("I could manage my responsibilities.", 1.5, [-1.7,-0.8,0.2,1.2]),
        mk("I kept up with daily activities.", 1.7, [-1.8,-0.9,0.1,1.1])
      ];
    default: return [];
  }
}

const responseOptions = ["Never", "Rarely", "Sometimes", "Often", "Always"];
const symptomDomains = new Set(["Fatigue","Pain Interference","Anxiety","Depression"]);
const functionDomains = new Set(["Physical Function","Ability to Participate in Social Roles"]);

/** GRM core **/
function logistic(x){ return 1.0/(1.0+Math.exp(-x)); }
function grmCategoryProbs(theta, a, b){
  // b: array of 4 thresholds for 5 categories
  const F = [1.0]; // F0 = 1 (P(Y>=1) = 1)
  for(let k=0;k<b.length;k++){ F.push(logistic(a*(theta - b[k]))); }
  F.push(0.0); // F_{m} = 0 for highest step (P(Y>=m+1)=0)
  const m = 5; // categories
  const P = new Array(m).fill(0);
  for(let k=0;k<m;k++){ P[k] = F[k] - F[k+1]; }
  return P;
}
function grmCategoryDerivs(theta, a, b){
  // derivative of category probs wrt theta
  const F = [1.0]; const dF = [0.0];
  for(let k=0;k<b.length;k++){
    const z = a*(theta - b[k]);
    const fk = logistic(z);
    F.push(fk);
    dF.push(a*fk*(1.0-fk));
  }
  F.push(0.0); dF.push(0.0);
  const m=5; const dP=new Array(m).fill(0);
  for(let k=0;k<m;k++){ dP[k] = dF[k] - dF[k+1]; }
  return dP;
}
function itemInformation(theta, item){
  const P = grmCategoryProbs(theta, item.a, item.b);
  const dP = grmCategoryDerivs(theta, item.a, item.b);
  let info = 0;
  for(let k=0;k<P.length;k++){
    const pk = Math.max(P[k], 1e-9);
    info += (dP[k]*dP[k]) / pk;
  }
  return info;
}
function prior(theta){
  // standard normal
  const invSqrt2Pi = 0.3989422804014327;
  return invSqrt2Pi * Math.exp(-0.5*theta*theta);
}
function eapTheta(responses){
  // responses: [{a,b, respIndex(0..4)}]
  const grid = []; const step=0.1;
  for(let t=-4.0;t<=4.0001;t+=step){ grid.push(parseFloat(t.toFixed(1))); }
  let weights = new Array(grid.length).fill(0);
  for(let i=0;i<grid.length;i++){
    const th = grid[i];
    let logp = Math.log(prior(th)+1e-12);
    for(const r of responses){
      const P = grmCategoryProbs(th, r.a, r.b);
      logp += Math.log(P[r.respIndex] + 1e-12);
    }
    weights[i] = logp;
  }
  // stabilize
  const maxLog = Math.max(...weights);
  weights = weights.map(w=> Math.exp(w - maxLog));
  const Z = weights.reduce((a,b)=>a+b,0);
  const norm = weights.map(w=> w/Z);
  const mean = norm.reduce((acc,w,i)=> acc + w*grid[i], 0);
  const var_ = norm.reduce((acc,w,i)=> acc + w*(grid[i]-mean)**2, 0);
  return { theta: mean, se: Math.sqrt(var_) };
}

/** Interpretations **/
function categoryFor(domain, t){
  if (symptomDomains.has(domain)){
    if (t < 45) return {label:"None–Mild", color:"bg-emerald-600"};
    if (t <= 55) return {label:"Average", color:"bg-sky-600"};
    if (t <= 65) return {label:"Moderate", color:"bg-amber-600"};
    return {label:"Severe", color:"bg-rose-600"};
  } else {
    if (t >= 60) return {label:"Above Average", color:"bg-emerald-600"};
    if (t >= 55) return {label:"Slightly Above", color:"bg-sky-600"};
    if (t >= 45) return {label:"Average", color:"bg-indigo-600"};
    if (t >= 35) return {label:"Mild Limitation", color:"bg-amber-600"};
    return {label:"Moderate–Severe Limitation", color:"bg-rose-600"};
  }
}
function interpret(domain,t){
  const base="PROMIS-style T-score (mean 50, SD 10).";
  const dir=symptomDomains.has(domain)?"Higher scores indicate MORE of the symptom/problem.":"Higher scores indicate BETTER function/ability.";
  let band=t<40?"Well below average (≤1 SD)":t<45?"Slightly below average":t<=55?"Average range":t<=60?"Slightly above average":"Well above average (≥1 SD)";
  let meaning;
  if (symptomDomains.has(domain)) meaning=t<45?"fewer/less severe symptoms than most people":t<=55?"symptom levels similar to most people":"more/more severe symptoms than most people";
  else meaning=t<45?"lower function/participation than most people":t<=55?"function/participation similar to most people":"better function/greater participation than most people";
  return `${band}. ${base} ${dir} For ${domain.toLowerCase()}, this suggests ${meaning}.`;
}

function Button({children,className="",variant="primary",...props}){
  const v = variant==="alt" ? "btn btn-alt" : variant==="success" ? "btn btn-success" : variant==="print" ? "btn btn-print" : "btn";
  return (<button className={`${v} ${className}`} {...props}>{children}</button>);
}

export default function App(){
  // State per domain
  const [domainIndex,setDomainIndex]=useState(0);
  const domain=domains[domainIndex];
  const bank = useMemo(()=>bankFor(domain),[domain]);

  const [administered, setAdministered] = useState([]); // indices administered
  const [responses, setResponses] = useState([]); // [{idx, respIndex}]
  const [theta, setTheta] = useState(0); // current estimate
  const [se, setSe] = useState(1.0);
  const [currentIdx, setCurrentIdx] = useState(null);
  const [finals,setFinals]=useState([]);
  const [summary,setSummary]=useState(false);

  const minItems=4, maxItems=10, targetSE=0.32; // ~3.2 T-score

  // Pick next item adaptively (max info at current theta) among not yet used
  function selectNextItem(currTheta){
    let best = -1, bestInfo = -1;
    for(let idx=0; idx<bank.length; idx++){
      if (administered.includes(idx)) continue;
      const info = itemInformation(currTheta, bank[idx]);
      if (info > bestInfo){ bestInfo = info; best = idx; }
    }
    return best;
  }

  // Start domain
  useEffect(()=>{
    // reset state for new domain
    setAdministered([]); setResponses([]); setTheta(0); setSe(1.0);
    // pick mid-difficulty item: closest threshold set around 0 via info at theta=0
    const infoAt0 = bank.map((it,idx)=> ({ idx, info: itemInformation(0, it) }));
    infoAt0.sort((a,b)=> b.info - a.info);
    setCurrentIdx(infoAt0[0]?.idx ?? 0);
  },[bank]);

  function answer(respIndex){
    // record
    const newAdm = [...administered, currentIdx];
    const newResps = [...responses, { idx: currentIdx, respIndex }];
    setAdministered(newAdm); setResponses(newResps);

    // re-estimate theta via EAP
    const eap = eapTheta(newResps.map(r => ({ a: bank[r.idx].a, b: bank[r.idx].b, respIndex: r.respIndex })));
    const newTheta = eap.theta; const newSE = eap.se;
    setTheta(newTheta); setSe(newSE);

    // stopping?
    const answered = newResps.length;
    if ( (answered >= minItems && newSE <= targetSE) || answered >= maxItems ){
      // finalize domain
      const tScore = Math.round(50 + 10*newTheta);
      const entry = { domain, tScore, se: Math.round(newSE*100)/100 };
      const all = [...finals, entry];
      setFinals(all);

      // move to next domain or summary
      if (domainIndex < domains.length-1) {
        setDomainIndex(d => d+1);
      } else {
        setSummary(true);
      }
      return;
    }

    // pick next item
    const nxt = selectNextItem(newTheta);
    setCurrentIdx(nxt);
  }

  if (summary){
    const data={ labels: finals.map(f=>f.domain), datasets:[{ label:"T-scores", data: finals.map(f=>f.tScore) }] };
    return (
      <div className="min-h-screen bg-cover bg-center flex items-center justify-center p-6 sm:p-10 text-white" style={{backgroundImage:"url('/clinic.jpg')",backgroundRepeat:"no-repeat"}}>
        <div className="bg-black/55 backdrop-blur-sm p-8 sm:p-10 rounded-3xl shadow-2xl w-full max-w-6xl">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-4xl sm:text-6xl font-extrabold tracking-tight">Texas Spine and Scoliosis</h2>
              <div className="text-lg sm:text-2xl mt-1 opacity-90">PROMIS-style CAT Summary</div>
            </div>
            <img src="/logo.png" alt="Clinic Logo" className="h-20 rounded-xl shadow-md" />
          </div>

          <div className="bg-white rounded-2xl p-6 text-black mb-8"><Bar data={data} /></div>

          <div className="overflow-x-auto mb-8">
            <table className="min-w-full text-left text-white">
              <thead className="uppercase tracking-wide text-indigo-200/90 text-sm">
                <tr><th className="py-3 pr-4">Domain</th><th className="py-3 pr-4">T-score</th><th className="py-3 pr-4">Category</th><th className="py-3">Brief explanation</th></tr>
              </thead>
              <tbody className="text-base">
                {finals.map((e,i)=>{
                  const cat=categoryFor(e.domain,e.tScore);
                  const isAlert = ( (symptomDomains.has(e.domain) && e.tScore>=65) || (functionDomains.has(e.domain) && e.tScore<35) );
                  return (
                    <tr key={i} className={`border-t border-white/10 ${isAlert? "bg-rose-900/30":""}`}>
                      <td className="py-4 pr-4 font-semibold">{e.domain}</td>
                      <td className={`py-4 pr-4 font-bold ${isAlert? "text-rose-300":"text-indigo-300"}`}>{e.tScore} <span className="opacity-70 text-sm">(SE {e.se})</span></td>
                      <td className="py-4 pr-4"><span className={`inline-block px-3 py-1 rounded-full text-white text-sm ${cat.color}`}>{cat.label}</span></td>
                      <td className="py-4 opacity-90">{interpret(e.domain,e.tScore)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-3 justify-center">
            <Button onClick={()=>{
              const doc=new jsPDF();
              doc.setFontSize(18); doc.text("Texas Spine and Scoliosis, Austin TX",20,20);
              doc.setFontSize(14); doc.text("PROMIS-style CAT Results",20,30);
              finals.forEach((e,i)=>{
                const y=45+i*24; const cat=categoryFor(e.domain,e.tScore).label;
                doc.setFontSize(12); doc.text(`${e.domain}: T-score ${e.tScore} (${cat}) (SE ${e.se})`,20,y);
                doc.setFontSize(10); doc.text(doc.splitTextToSize(interpret(e.domain,e.tScore),170),20,y+8);
              });
              doc.save("PROMIS_style_results.pdf");
            }}>Export PDF</Button>
            <Button className="btn-success" onClick={()=> window.location.href="mailto:?subject=PROMIS-style CAT Results - Texas Spine and Scoliosis&body=Attached or see on screen."}>Email Results</Button>
            <Button className="btn-print" onClick={()=> window.print()}>Print</Button>
            <Button className="btn-alt" onClick={()=> window.location.href="https://texasspineandscoliosis.com/"}>Submit & Finish</Button>
          </div>

          <p className="text-center text-lg mt-8">Thank you for taking the survey.</p>
        </div>
      </div>
    );
  }

  // If item not yet chosen (initial render), show a loader-ish card
  if (currentIdx===null){
    return (
      <div className="min-h-screen p-6 sm:p-12 bg-cover bg-center flex flex-col justify-center items-center text-white" style={{backgroundImage:"url('/clinic.jpg')",backgroundRepeat:"no-repeat"}}>
        <div className="bg-black/45 backdrop-blur-sm p-10 rounded-3xl shadow-2xl w-full max-w-4xl text-center">
          <div className="text-4xl font-bold mb-2">Texas Spine and Scoliosis</div>
          <div className="opacity-80 mb-6">Loading adaptive survey…</div>
        </div>
      </div>
    );
  }

  const item = bank[currentIdx];

  return (
    <div className="min-h-screen p-6 sm:p-12 bg-cover bg-center flex flex-col justify-center items-center text-white" style={{backgroundImage:"url('/clinic.jpg')",backgroundRepeat:"no-repeat"}}>
      <div className="bg-black/45 backdrop-blur-sm p-6 sm:p-12 rounded-3xl shadow-2xl w-full max-w-4xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight">Texas Spine and Scoliosis</h1>
          <div className="text-base sm:text-xl mt-1 opacity-90">Health Survey</div>
          <div className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 text-indigo-200">
            <span className="text-lg font-semibold">{domain}</span>
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-white text-gray-900 rounded-3xl p-8 sm:p-12 text-center shadow-xl">
          <div className="text-2xl sm:text-4xl font-semibold leading-snug mb-10">{item.prompt}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {["Never","Rarely","Sometimes","Often","Always"].map((label, idx)=> (
              <Button key={label} onClick={()=> answer(idx)} className="py-6 w-full text-xl">{label}</Button>
            ))}
          </div>
          <div className="text-xs text-gray-500 mt-6">Adaptive testing: typically 4–8 questions per domain, based on your responses.</div>
        </div>

        {/* Inline status */}
        <div className="mt-4 text-sm opacity-80">
          Estimated precision (SE): {se.toFixed(2)} · Target ≤ {targetSE}
        </div>
      </div>
    </div>
  );
}
