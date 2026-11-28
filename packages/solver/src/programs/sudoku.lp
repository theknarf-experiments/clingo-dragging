% The caller supplies #const n and #const b, plus given(Cell, Number).
cell(0..n*n-1).
number(1..n).

% Each cell gets exactly one number.
1 { value(C,V) : number(V) } 1 :- cell(C).

% A clue is fixed.
:- given(C,V), not value(C,V).

% No equal numbers in a row, column, or box.
:- value(A,V), value(B,V), A < B, A/n = B/n.
:- value(A,V), value(B,V), A < B, A\n = B\n.
:- value(A,V), value(B,V), A < B,
   (A/n)/b = (B/n)/b, (A\n)/b = (B\n)/b.

#show value/2.
