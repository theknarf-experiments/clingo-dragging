% The input supplies tasks, current start/duration data, dependency edges, and gesture locks.
% Five workdays, each with sixteen half-hour slots (09:00–17:00).
boundary(0..80).
slot(0..79).
#defined task/1.
#defined current/3.
#defined fixed_duration/2.
#defined fixed_start/2.
#defined before/2.
#defined new_task/1.
#defined locked/1.

% Starts move a whole task. Only a duration gesture unlocks its length.
candidate(T,S,E) :- fixed_duration(T,D), boundary(S), E = S+D,
                    boundary(E), S < E, S/16 = (E-1)/16.
candidate(T,S,E) :- fixed_start(T,S), boundary(E), S < E, S/16 = (E-1)/16.
candidate(T,S,E) :- new_task(T), boundary(S), boundary(E), S < E, S/16 = (E-1)/16.
1 { span(T,S,E) : candidate(T,S,E) } 1 :- task(T).
:- fixed_duration(T,D), span(T,S,E), E-S != D.
:- fixed_start(T,A), span(T,S,E), S != A.

% A lock pins both start and duration, even during someone else's gesture.
:- locked(T), current(T,A,B), span(T,S,E), S != A.
:- locked(T), current(T,A,B), span(T,S,E), E != B.

% One shared studio. Occupancy avoids comparing every pair of possible intervals.
occupies(T,B) :- span(T,S,E), slot(B), S <= B, B < E.
:- slot(B), 2 { occupies(T,B) : task(T) }.

% Dependency edges are data. They may cross days; cycles are invalid.
precedes(A,B) :- before(A,B).
precedes(A,C) :- precedes(A,B), before(B,C).
:- precedes(T,T).
begins(T,S) :- span(T,S,_).
finishes(T,E) :- span(T,_,E).
:- before(A,B), finishes(A,E), begins(B,S), E > S.

% Find a nearest valid complete schedule for each gesture target.
#minimize { |S-A|,T,start : span(T,S,E), current(T,A,B);
            |E-B|,T,end : span(T,S,E), current(T,A,B) }.
#show span/3.
