% Three seventh chords, four ordered voices. Chord tones come from data.
chord(0..2). voice(0..3).
pitch(48..76).
eligible(C,P) :- tone(C,T,_), pitch(P), P\12 = T.
1 { note(C,V,P) : eligible(C,P) } 1 :- chord(C), voice(V).

% Every chord tone exactly once: complete seventh chords, no doubling.
:- tone(C,T,_), #count { V : note(C,V,P), P\12 = T } != 1.
:- note(C,V,P), note(C,V+1,Q), P >= Q.
% A playable hand span, supplied by the selected spacing setting.
:- note(C,0,L), note(C,3,H), span(S), H-L > S.

% Follow each voice horizontally; bound the largest individual leap.
:- note(C,V,P), note(C+1,V,Q), leap(L), |Q-P| > L.
% Pinning any chord preserves its voicing while exploring its neighbors.
:- fixed(C,V,P), not note(C,V,P).

#show note/3.
