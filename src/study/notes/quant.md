# Quantitative Methods

Exam weight 5-10%. Seven modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Symbols: n observations, k independent variables, SSE unexplained variation, SST total variation, RSS explained variation.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. Course pages below were downloaded
and the relevant passages read.

| Key | Source |
|---|---|
| PSU | Penn State STAT 501 lessons 6 to 8 and 10 to 13; STAT 510 lesson 11 (ARCH), lesson 4 on seasonal models (extract) |
| ITER | Hanck and others, "Introduction to Econometrics with R", chapters 9, 14 to 16 |
| FPP | Hyndman and Athanasopoulos, "Forecasting: Principles and Practice", 3rd edition, chapters 5, 7 and 9 |
| VT | Virginia Tech AAEC 5126 notes on serial correlation |
| UW | Zivot, University of Washington, cointegration chapter |
| WISC | Hansen, University of Wisconsin, Econ 390 lecture 22 |
| DUKE | Nau, Duke University, regression and forecasting notes |
| GOOG | Google machine learning courses |
| SKL | scikit-learn user guide |
| SCIPY | SciPy guide to trimming and winsorizing (extract) |
| TDS | Articles on text preparation (extract) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Multiple regression basics

**QM-RB1 [confirmed]** **Uses and slopes.** Uses: explain a variable, test a theory, or forecast. A slope is the expected change in Y for a
one-unit change in that X, **holding the other X variables constant**. *PSU, ITER, WIKI (Linear regression).*

**QM-RB2 [confirmed]** **Regression assumptions.** Linear relation, errors with constant variance, errors not correlated with each other,
errors normally distributed, and no exact linear relation among the X variables. *PSU, DUKE, ITER.*

**QM-RB3 [confirmed]** **Residual plots.** Residuals against predicted values should show no pattern. A curve suggests the wrong
form, a fan shape suggests changing variance. A normal Q-Q plot should be close to a straight line. *PSU, DUKE.*

**QM-RB4 [derived]** **Predicted value.** `Y = b0 + b1 x X1 + b2 x X2 + ...` Use every coefficient, significant or not, since the
others were estimated with it in the model.

---

## 2. Fit and joint tests

**QM-FT1 [confirmed]** **R-squared.** `R-squared = RSS / SST = 1 - SSE / SST`. It never falls when a variable is added. *WIKI (Coefficient of
determination), PSU, FPP.*

**QM-FT2 [confirmed]** **Adjusted R-squared.** `Adjusted R-squared = 1 - [(n - 1) / (n - k - 1)] x (1 - R-squared)`. It can fall when a weak variable
is added, and can be negative. *WIKI (Coefficient of determination), PSU, FPP.*

**QM-FT3 [confirmed]** **AIC and BIC.** Lower is better. Both penalize extra variables, and BIC penalizes more. AIC suits
forecasting. *FPP, WIKI (AIC, BIC), PSU.*

**QM-FT4 [confirmed]** **F-test of the whole model.** H0: all slopes are zero.
`F = (RSS / k) / (SSE / (n - k - 1))` One-tailed. *PSU, WIKI (F-test).*

**QM-FT5 [confirmed]** **Joint test of coefficients.** Compare the full model with a restricted one that leaves them out.
`F = [(SSE restricted - SSE full) / q] / [SSE full / (n - k - 1)]`
k is from the full model. Models must be nested. *PSU, WIKI (F-test).*

### Worked example

n = 60, k = 4, SST = 500, SSE = 200. R-squared 0.60. Adjusted: 1 - (59/55) x 0.40 = 0.571. F = (300/4) / (200/55) = 20.6.
Drop two variables and SSE becomes 240. Joint F = (40/2) / (200/55) = 5.5.

---

## 3. Model misspecification

**QM-MS1 [confirmed]** **Omitted variable.** If it matters for Y **and** is correlated with an included X, slopes are biased and
inconsistent. *WIKI (Omitted-variable bias), ITER.*

**QM-MS2 [confirmed]** **Wrong functional form.** Wrong functional form, such as a straight line through a curve, also biases slopes. A log or squared
term may fix it. *ITER, PSU, DUKE.*

**QM-MS3 [confirmed]** **Pooling across regimes.** Pooling data from periods or groups with different true coefficients gives misleading estimates. Test
for a break with a Chow test. *ITER, WIKI (Chow test).*

**QM-MS4 [confirmed]** **Heteroskedasticity.** Error variance is not constant. Slopes stay consistent, standard errors are wrong.
The harmful kind is conditional: variance moves with the X variables. *WIKI (Heteroskedasticity), ITER.*

**QM-MS5 [confirmed]** **Breusch-Pagan test.** Regress squared residuals on the X variables. `Statistic = n x R-squared of that
regression`, chi-square with k degrees of freedom, one-tailed. H0: no conditional heteroskedasticity. *WIKI
(Breusch-Pagan), PSU.*

**QM-MS6 [confirmed]** **Robust standard errors.** Fix: robust (White) standard errors. Slopes do not change. *WIKI (Heteroskedasticity-consistent standard
errors), ITER.*

**QM-MS7 [confirmed]** **Serial correlation.** Errors correlate over time. If positive, standard errors are usually too small, so
t-statistics are too big and false positives rise. *WIKI (Autocorrelation), VT, ITER.*

**QM-MS8 [confirmed]** **Serial correlation with a lagged Y.** Slopes stay consistent, **unless** the model includes a lagged Y. Then they are inconsistent. *VT, Perron
(Boston University, extract).*

**QM-MS9 [confirmed]** **Durbin-Watson statistic.** `DW is about 2 x (1 - r)`, r the correlation of neighboring residuals. 2 means none,
below 2 positive, above 2 negative. First-order only, and not valid with a lagged Y. *WIKI (Durbin-Watson), DUKE, VT.*

**QM-MS10 [confirmed]** **Breusch-Godfrey test.** Breusch-Godfrey tests several lags and works with a lagged Y. *WIKI (Breusch-Godfrey), VT.*

**QM-MS11 [confirmed]** **Newey-West standard errors.** Fix: Newey-West standard errors, which handle serial correlation and heteroskedasticity together.
*ITER, VT, WIKI (Newey-West).*

**QM-MS12 [confirmed]** **Multicollinearity.** X variables are highly correlated. Slopes stay consistent but standard errors swell.
Sign: a significant F with insignificant t-statistics. *WIKI (Multicollinearity), PSU.*

**QM-MS13 [confirmed]** **Variance inflation factor.** `VIF = 1 / (1 - R-squared of that X on the others)`. Above 5 (some say 4) look closer. Above 10 is
serious. *PSU, WIKI (VIF).*

**QM-MS14 [confirmed]** **Fixing multicollinearity.** Drop a variable, use a different proxy, or get more data. If the aim is only to forecast, it may
not matter. *PSU, WIKI (Multicollinearity).*

**QM-MS15 [derived]** **Unconditional heteroskedasticity.** Unconditional heteroskedasticity (error variance changes, but not with the X variables) does little harm. The usual standard
error formula goes wrong only when error variance moves with the squared distance of X from its mean. If the two are unrelated, the formula still holds on
average in large samples. From the variance of the OLS slope.

### Traps

- Robust standard errors change t-statistics, not slopes.
- Breusch-Pagan uses R-squared from the regression on squared residuals, not from the original model.
- Multicollinearity inflates standard errors. Positive serial correlation shrinks them.

---

## 4. Influence, dummies and logistic regression

**QM-EX1 [confirmed]** **Leverage, outliers and influence.** High leverage: an extreme X value. Outlier: an extreme Y value. Influential: dropping it changes the
results. *PSU, WIKI (Influential observation).*

**QM-EX2 [confirmed]** **Leverage.** Leverage runs from 0 to 1 and averages (k + 1)/n. A common flag is `leverage > 3 x (k + 1) / n`. Some use
2. *PSU, WIKI (Leverage).*

**QM-EX3 [confirmed]** **Studentized residuals.** Refit without the point, then scale its residual. Compare with a t-distribution
with n - k - 2 degrees of freedom. *PSU, WIKI (Studentized residual).*

**QM-EX4 [confirmed]** **Cook's distance.** Cook's distance combines residual and leverage. Above 0.5 deserves a look, above 1 is likely
influential. *PSU; WIKI (Cook's distance) for the cutoff of 1.*

**QM-EX5 [confirmed]** **Dummy variables.** For a trait with c categories use c - 1 dummies. The slope is the average gap from the
omitted category. *PSU, WIKI (Dummy variable).*

**QM-EX6 [confirmed]** **Intercept and slope dummies.** An intercept dummy shifts the line up or down. A slope dummy (dummy times X) changes its steepness. *PSU,
ITER.*

**QM-EX7 [confirmed]** **Logistic regression.** Logistic regression is for a yes-or-no Y. `ln(P / (1 - P)) = b0 + b1 x X1 + ...` Coefficients come from
maximum likelihood. *PSU, WIKI (Logistic regression), GOOG.*

**QM-EX8 [derived]** **Probability from log odds.** `P = 1 / (1 + e^(-log odds))`. Solve EX7 for P.

**QM-EX9 [confirmed]** **Reading a logistic slope.** A one-unit rise in X multiplies the odds by `e^b`. It is not a change of b in the probability. *PSU, WIKI
(Logistic regression).*

**QM-EX10 [confirmed]** **Likelihood ratio test for nested models.** `LR = -2 x (log likelihood restricted - log likelihood
full)`, chi-square with q degrees of freedom. A log likelihood closer to zero is a better fit. *PSU, WIKI (Likelihood-ratio
test).*

**QM-EX11 [flagged]** A Cook's distance cutoff that depends on sample size, such as 2 x square root of (k/n). Sources differ on
the rule. Use 0.5 and 1 unless a question gives another. Searched again December 23, 2026 and left out for good.

---

## 5. Time-series analysis

**QM-TS1 [confirmed]** **Linear and log-linear trends.** Linear trend: grows by a constant **amount**. Log-linear trend: grows at a constant **rate**.
`ln y = b0 + b1 x t`, so `y = e^(b0 + b1 x t)`. *DUKE, FPP.*

**QM-TS2 [derived]** **Growth rate from a log-linear trend.** `e^b1 - 1` a period. Ratio of two neighboring values.

**QM-TS3 [confirmed]** **Trend models with correlated errors.** Trend models often leave serially correlated errors. If so, the trend does not capture the series, and
an autoregressive model may. *DUKE, ITER, FPP.*

**QM-TS4 [confirmed]** **Covariance stationary series.** Mean, variance and covariance with its own past stay the same over time. Without
it, an autoregressive model's results are not valid. *FPP, WIKI (Stationary process), ITER.*

**QM-TS5 [confirmed]** **Autoregressive models.** AR(p) uses the last p values. `x_t = b0 + b1 x x_(t-1)` for AR(1). A forecast two steps ahead uses the
one-step forecast as its input. *FPP, WIKI (Autoregressive model).*

**QM-TS6 [confirmed]** **Checking an autoregressive model.** Residual autocorrelations should not be significant. `t = autocorrelation / (1 / square root
of T)`. If one is, add that lag. Durbin-Watson does not work here. *PSU, FPP (same error bands), WIKI (Durbin-Watson).*

**QM-TS7 [derived]** **Mean-reverting level, AR(1).** `b0 / (1 - b1)`. Set x_t equal to x_(t-1). Above it, the forecast falls.
Below it, it rises. *WIKI (Autoregressive model) gives the mean the same way.*

**QM-TS8 [confirmed]** **Out-of-sample error.** Compare models by out-of-sample root mean squared error (RMSE). Lower is better. In-sample fit flatters
complex models. *FPP, WIKI (RMSD).*

**QM-TS9 [confirmed]** **Choosing the sample period.** Coefficients can change over time. Longer samples give precision but may mix regimes. *ITER, FPP.*

**QM-TS10 [confirmed]** **Random walk.** `x_t = x_(t-1) + error`. Best forecast is today's value. With drift, add a constant. It has
no mean-reverting level and its variance grows, so it is not stationary. *FPP, WIKI (Random walk).*

**QM-TS11 [confirmed]** **Unit root.** Unit root: b1 = 1. Fix by first differencing: model `x_t - x_(t-1)`. *FPP, ITER, WIKI (Unit root).*

**QM-TS12 [confirmed]** **Dickey-Fuller test.** Regress the change in x on lagged x. H0: g = b1 - 1 = 0, a unit root. Rejecting means no
unit root. Uses its own critical values, not the usual t. *WIKI (Dickey-Fuller), ITER.*

**QM-TS13 [confirmed]** **Seasonality.** Seasonality shows as a significant residual autocorrelation at the seasonal lag: 4 for quarters, 12 for
months. Add that lag to the model. *PSU, FPP, WIKI (Seasonality).*

**QM-TS14 [confirmed]** **ARCH.** Error variance depends on the last squared error. Regress squared residuals on their own lag. If
the slope is significant, ARCH is present and standard errors are off. `Next variance = a0 + a1 x last squared error`
*PSU, WIKI (ARCH), ITER.*

**QM-TS15 [confirmed]** **Regressing one series on another.** Neither has a unit root: fine. One has: do not use it. Both have: fine
only if cointegrated, meaning they share a long-run relation. *UW, WISC, ITER, WIKI (Cointegration, Unit root).*

**QM-TS16 [confirmed]** **Engle-Granger test.** Run the regression, then test its residuals for a unit root. Rejecting means the
series are cointegrated. *ITER, UW, WIKI (Cointegration).*

### Worked example

x_t = 2 + 0.6 x x_(t-1), last value 10. Next: 8.0. Two ahead: 6.8. Mean-reverting level: 2 / 0.4 = 5.0.
Seasonal: 0.5 + 0.2 x last quarter + 0.7 x same quarter last year, with 10 and 12: 10.9.

### Traps

- For a one-step forecast with a seasonal lag, count back from the forecast period, not from today.
- Dickey-Fuller: the null **is** the unit root.
- In a log-linear trend, take the exponential at the end.

---

## 6. Machine learning

**QM-ML1 [confirmed]** **Kinds of learning.** Supervised: learns from labeled data. Continuous target: regression. Category: classification.
Unsupervised: no labels, looks for structure. *GOOG, SKL, WIKI (Supervised learning, Unsupervised learning).*

**QM-ML2 [confirmed]** **Overfitting.** Learns noise in the training data and does badly on new data. High bias means underfitting.
High variance means overfitting. *GOOG, SKL, WIKI (Bias-variance tradeoff).*

**QM-ML3 [confirmed]** **Training, validation and test samples.** Training fits the model, validation tunes it, test gives the final check once. *GOOG, SKL.*

**QM-ML4 [confirmed]** **Curing overfitting.** Two cures for overfitting: penalize complexity, and cross-validate. In k-fold, each fold takes one turn
as the validation sample. *SKL, GOOG, WIKI (Cross-validation).*

**QM-ML5 [confirmed]** **LASSO.** LASSO is a penalized regression. It adds a penalty on the size of coefficients and sets some to zero, so
it also selects features. *SKL, WIKI (Lasso).*

**QM-ML6 [confirmed]** **Support vector machine.** Finds the boundary with the widest margin between classes. Soft margins allow
some mistakes. Good with many features. *SKL, WIKI (SVM).*

**QM-ML7 [confirmed]** **Nearest neighbor.** Classify by the majority among the k closest points. Small k follows noise, large k
blurs classes. *SKL, WIKI (k-NN).*

**QM-ML8 [confirmed]** **Classification and regression trees (CART).** Splits data step by step. Easy to explain, easy to overfit.
Limit depth or prune. *SKL, WIKI (Decision tree learning).*

**QM-ML9 [confirmed]** **Ensembles and bagging.** Ensemble: combine many models. Bagging trains each on a random sample drawn with replacement. Averaging
reduces variance. *SKL, WIKI (Bagging, Ensemble learning), GOOG.*

**QM-ML10 [confirmed]** **Random forest.** Bagged trees that also see only a random subset of features at each split. Less overfit
than one tree, harder to explain. *GOOG, SKL, WIKI (Random forest).*

**QM-ML11 [confirmed]** **Principal components analysis (PCA).** Turns many correlated features into a few uncorrelated ones that
keep most of the variance. Hard to interpret, and features should be on one scale first. *SKL, WIKI (PCA, Scree plot).*

**QM-ML12 [confirmed]** **K-means clustering.** You choose k, and each point joins the nearest center. Results depend on the starting
centers. *SKL, WIKI (K-means).*

**QM-ML13 [confirmed]** **Hierarchical clustering.** No need to set the number first. Agglomerative builds up from single points,
divisive splits from the top. Shown as a dendrogram. *SKL, WIKI (Hierarchical clustering).*

**QM-ML14 [confirmed]** **Neural networks.** Layers of nodes with nonlinear activation functions. Deep learning uses many hidden
layers. Good for complex patterns, needs much data. *GOOG, WIKI (Neural network, Deep learning).*

**QM-ML15 [confirmed]** **Reinforcement learning.** An agent learns by trial and error to maximize a reward. *WIKI (Reinforcement
learning), GOOG.*

**QM-ML16 [derived]** **Choosing a method.** Labels and a number: penalized regression, CART, forest. Labels and a category: SVM, k-NN, CART,
forest. No labels, too many features: PCA. No labels, want groups: k-means or hierarchical. From ML1 and ML5 to ML13.

---

## 7. Big data projects

**QM-BD1 [confirmed]** **Steps of a project.** Define the problem, collect data, prepare it, explore it, train and evaluate. Text needs extra
steps to become structured. *GOOG, DeepLearning.AI and TDWI overviews (extracts).*

**QM-BD2 [confirmed]** **Cleaning data.** Cleaning looks for missing, invalid, inconsistent and duplicate entries. *GOOG, WIKI (Data wrangling).*

**QM-BD3 [confirmed]** **Outliers.** Trimming removes extreme values. Winsorizing replaces them with the nearest allowed value.
*SCIPY, WIKI (Winsorizing).*

**QM-BD4 [confirmed]** **Scaling.** Normalization: `(X - min) / (max - min)`, from 0 to 1, sensitive to outliers. Standardization:
`(X - mean) / standard deviation`, less sensitive. *GOOG, WIKI (Feature scaling), SKL.*

**QM-BD5 [confirmed]** **Preparing text.** Strip tags, punctuation and extra spaces, then lowercase, remove stop words, and stem
or lemmatize. Stemming chops word endings by rule. Lemmatization finds the dictionary form. *TDS, WIKI (Stemming,
Lemmatization, Stop word).*

**QM-BD6 [confirmed]** **Tokens and n-grams.** Tokens are the pieces of text. A bag of words ignores order. N-grams keep short sequences. *SKL, WIKI
(Bag-of-words, N-gram), GOOG.*

**QM-BD7 [confirmed]** **TF-IDF.** `Term share in the document x log(documents / documents with the term)`. High for words common
here and rare elsewhere. The log base varies. *SKL, WIKI (tf-idf).*

**QM-BD8 [confirmed]** **Feature engineering and selection.** Feature selection keeps useful features, by frequency, chi-square or mutual information. Feature
engineering creates new ones, such as one-hot dummies. *SKL, GOOG, WIKI (Feature selection, One-hot).*

**QM-BD9 [confirmed]** **Precision and recall.** `Precision = TP / (TP + FP)`. Use when false positives cost most. `Recall = TP / (TP + FN)`. Use when
false negatives cost most. *GOOG, WIKI (Precision and recall).*

**QM-BD10 [confirmed]** **Accuracy and F1.** `Accuracy = (TP + TN) / all`. Misleading when classes are unbalanced. `F1 = 2 x P x R / (P + R)`. *GOOG,
WIKI (F-score).*

**QM-BD11 [confirmed]** **ROC curve.** True positive rate against false positive rate. Area under it (AUC): 1.0 perfect, 0.5 no
better than guessing. *GOOG, WIKI (ROC).*

**QM-BD12 [confirmed]** **Tuning.** Parameters are learned from data. Hyperparameters are set before training. Grid search tries
combinations. *SKL, WIKI (Hyperparameter optimization).*

**QM-BD13 [derived]** **Reading training and validation errors.** High training and validation error: underfit. Low training but high validation error:
overfit. From ML2 and ML3.

**QM-BD14 [flagged]** "Base error" as a name for unavoidable error in learning curves. No independent source found for the term. Searched again December 23, 2026 and left out for good.

### Worked example

TP 60, FP 20, FN 40, TN 80. Precision 0.75, recall 0.60, accuracy 0.70, F1 = 0.667.

---

## How Level II tests this topic

Output tables with gaps to fill, a named test with its statistic and critical value, and a choice of what to fix. Machine
learning is mostly matching a method to a problem. Know the null hypothesis of every test.
This is my own summary of the public outline, not of any exam.

## Open flags

EX11, BD14. Neither is used on a card or in a question.
