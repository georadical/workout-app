// Catalog data ported verbatim from the classic app (classic.html).
/* eslint-disable */
export const EXTRA={
  "pushup":{name:"Push-up",group:"chest_triceps",muscles:"Chest · Triceps · Anterior delt",cue:"Body in a straight line, elbows ~45°",videoUrl:"https://m.youtube.com/results?search_query=push+up+proper+form+technique"},
  "pike-pushup":{name:"Pike push-up",group:"shoulders",muscles:"Delts · Triceps · Upper chest",cue:"Hips high, head travels between the hands",videoUrl:"https://m.youtube.com/results?search_query=pike+push+up+shoulders+technique"},
  "chinup":{name:"Chin-up",group:"back_biceps",muscles:"Lats · Biceps · Forearms",cue:"Supinated grip, pull chest to the bar",videoUrl:"https://m.youtube.com/results?search_query=chin+up+proper+form+technique"},
  "inverted-row":{name:"Inverted row",group:"back_biceps",muscles:"Mid-back · Lats · Biceps",cue:"Body rigid, pull chest to the bar",videoUrl:"https://m.youtube.com/results?search_query=inverted+row+bodyweight+technique"},
  "hanging-leg-raise":{name:"Hanging leg raise",group:"core",muscles:"Lower abs · Hip flexors · Grip",cue:"Hang from the bar, raise straight legs",videoUrl:"https://m.youtube.com/results?search_query=hanging+leg+raise+proper+form"},
  "hanging-knee-raise":{name:"Hanging knee raise",group:"core",muscles:"Lower abs · Hip flexors · Grip",cue:"Hang from the bar, drive knees to chest",videoUrl:"https://m.youtube.com/results?search_query=hanging+knee+raise+abs+technique"}
};

export const EXTRA_GROUPS={ chest_triceps:["pushup"], shoulders:["pike-pushup"], back_biceps:["chinup","inverted-row"], core:["hanging-leg-raise","hanging-knee-raise"] };

export const ICON_SVG={
  barbell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="2.5" y1="12" x2="21.5" y2="12"/><line x1="6" y1="8" x2="6" y2="16"/><line x1="18" y1="8" x2="18" y2="16"/><line x1="3.5" y1="10" x2="3.5" y2="14"/><line x1="20.5" y1="10" x2="20.5" y2="14"/></svg>',
  dumbbell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="9" y1="12" x2="15" y2="12"/><line x1="6" y1="8.5" x2="6" y2="15.5"/><line x1="18" y1="8.5" x2="18" y2="15.5"/><line x1="4" y1="10" x2="4" y2="14"/><line x1="20" y1="10" x2="20" y2="14"/></svg>',
  kettlebell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9.5 7.5a2.6 2.6 0 0 1 5 0"/><path d="M8.8 8.2C7 9.4 6 12 6 14.5A4.5 4.5 0 0 0 10.5 19h3A4.5 4.5 0 0 0 18 14.5c0-2.5-1-5.1-2.8-6.3z"/></svg>',
  machine:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6" height="16" rx="1"/><circle cx="16" cy="6" r="1.4"/><path d="M16 7.4V11l3 4"/></svg>',
  bodyweight:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.6" r="2"/><path d="M12 7.5v6"/><path d="M7.5 10 12 12l4.5-2"/><path d="M12 13.5 9 20M12 13.5 15 20"/></svg>',
  cardio:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12.5H7l2-6 3.5 11 2-5h5"/></svg>'
};

export const EQUIP_MAP={
  bench:'barbell','incline-bb':'barbell',cgbp:'barbell',ohp:'barbell','push-press':'barbell','row-barbell':'barbell',deadlift:'barbell',rdl:'barbell','good-morning':'barbell',squat:'barbell','front-squat':'barbell',curl:'barbell',
  'db-bench':'dumbbell','incline-db':'dumbbell','db-press-seated':'dumbbell','arnold-press':'dumbbell','lat-raise':'dumbbell','seated-lat-raise':'dumbbell','lean-lat-raise':'dumbbell','rear-delt-fly':'dumbbell','db-row':'dumbbell','chest-supp-row':'dumbbell','db-curl':'dumbbell','hammer-curl':'dumbbell',lunge:'dumbbell','reverse-lunge':'dumbbell','goblet-squat':'dumbbell','bulgarian-split-squat':'dumbbell','oh-tri-ext':'dumbbell',skullcrusher:'dumbbell','db-calf-raise':'dumbbell',
  'tri-pushdown':'machine','face-pull':'machine','lat-pulldown':'machine','leg-press':'machine','leg-curl':'machine',calf:'machine',
  dip:'bodyweight',pullup:'bodyweight',chinup:'bodyweight','assisted-pullup':'bodyweight','inverted-row':'bodyweight',pushup:'bodyweight','pike-pushup':'bodyweight',plank:'bodyweight','side-plank':'bodyweight','hollow-hold':'bodyweight','dead-bug':'bodyweight','ab-wheel':'bodyweight','hanging-leg-raise':'bodyweight','hanging-knee-raise':'bodyweight','nordic-curl':'bodyweight','glute-ham-raise':'bodyweight','single-leg-calf':'bodyweight','step-up':'bodyweight','band-pull-apart':'bodyweight',
  'cardio-liss':'cardio','cardio-hiit':'cardio'
};

