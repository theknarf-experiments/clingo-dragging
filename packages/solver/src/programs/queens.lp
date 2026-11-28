row(0..4).
column(0..4).

% One queen per column; no shared row or diagonal.
1 { queen(C,R) : row(R) } 1 :- column(C).
:- queen(A,R), queen(B,R), A < B.
:- queen(A,R), queen(B,S), A < B, |R-S| = B-A.

#show queen/2.
