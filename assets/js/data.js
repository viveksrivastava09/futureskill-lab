/* ==========================================================================
   FutureSkill Lab: site content
   Edit this file to change projects, publications, grants and the timeline.
   Everything here comes from Dr. Vivek Srivastava's CV and project records.
   ========================================================================== */

window.SITE = {
  /* Contact details used by the Contact section. Change in one place. */
  contact: {
    // Split in two so simple spam bots can't harvest the address from the page source.
    emailUser: "vivek",
    emailDomain: "futureskilllab.ca",
    linkedin: "https://www.linkedin.com/in/vivek-srivastava-phd/",
    location: "Vancouver, British Columbia, Canada",
    // Optional: paste a booking page link (for example a Google Calendar
    // appointment schedule) between the quotes. Every "Book a free call"
    // button then opens it. Leave empty to send visitors to the contact form.
    bookingUrl: "https://calendar.app.google/RbZHhzP3Rj82xAmN9"
  },

  /* ---------------------------------------------------------------- PROJECTS
     status: "current" | "completed"
     sectors: any of "forests", "agriculture", "watersheds", "research"
     takeaway: one or two plain sentences with the result (or, for current
     work, what it will give the client). Shown first on the project page.
     numbers: optional key figures for the "In short" box. Real figures only.
     slug: the page address, www.futureskilllab.ca/projects/<slug>/. After
     editing a project, run: python tools/build_pages.py                      */
  projects: [
    {
      id: "iris",
      slug: "insect-risk-intelligence-system",
      title: "IRIS: Insect Risk Intelligence System",
      status: "current",
      years: "2025-2028",
      sectors: ["agriculture"],
      role: "Co-principal investigator · lead for models, maps, portal and field app",
      with: "Agriculture and Agri-Food Canada (Saskatoon) · Saskatchewan Agriculture Development Fund",
      summary: "A spatial pest risk platform for Prairie agriculture that combines species distribution models, climate projections and farmer-reported observations.",
      takeaway: "The field app is live and collecting pest reports from farmers and agronomists. Risk maps for 22 pest and beneficial insect groups are in development.",
      numbers: [{ value: "13", label: "crop pests in scope" }, { value: "9", label: "beneficial insect groups" }, { value: "2", label: "languages in the field app" }],
      metric: { value: "22", label: "pest & beneficial taxa in scope" },
      challenge: "Prairie growers, agronomists and regulators need to know where crop pests are likely to establish and spread as the climate warms and pest management options change, including ahead of the 2026 PMRA regulatory review of neonicotinoid seed treatments.",
      did: [
        "Species distribution models and spread maps for priority Prairie crop pests and their natural enemies, under climate change scenarios.",
        "A bilingual (English/French) Survey123 app for farmers and agronomists to report pests and beneficial insects. It is deployed and collecting reports.",
        "A project ArcGIS Hub with species pages and interactive distribution maps, with public StoryMaps in development.",
        "Privacy by design: GPS sharing is optional, and public maps aggregate reports to hexagons."
      ],
      outcome: [
        "Models and maps in development for 22 pest and beneficial insect taxa (13 pests, 9 beneficial groups).",
        "Funded by a CAD $320,000 Agriculture Development Fund grant (2025-2028), co-funded by Saskatchewan's oilseed, pulse and wheat commissions. Principal investigators: Tyler Wist and Vivek Srivastava.",
        "Builds on an earlier CAD $253,000 Western Grains Research Foundation project.",
        "IRIS is publicly funded research. Its tools are delivered through the project, not by FutureSkill Lab."
      ],
      tools: ["R", "Ensemble SDMs", "ClimateNA", "Python", "ArcGIS Online", "ArcGIS Hub", "Experience Builder", "Survey123", "StoryMaps"]
    },
    {
      id: "sof",
      slug: "provincial-forest-reporting-platform",
      title: "State of the Forest reporting platform",
      status: "current",
      years: "2026-2027",
      sectors: ["forests"],
      role: "Consultant, FutureSkill Lab · data architecture, analytics and portal prototype",
      with: "BC Ministry of Forests",
      summary: "Data architecture, feasibility analysis and an interactive portal prototype for B.C.'s State of the Forest reporting.",
      takeaway: "The province has a five-step target architecture, agreed with its data and IT partners, and a working portal prototype in which every figure is re-checked by independent scripts.",
      metric: { value: "5-step", label: "target architecture" },
      challenge: "The province reports on its forests using inventory, LiDAR, wildfire, old-growth and economic data held by different teams in different systems. The province needs a platform that brings these together, publishes them openly and keeps them current.",
      did: [
        "A feasibility study and options analysis for the platform's hosting and data architecture.",
        "A plain five-step target architecture (sources, prepare, review, publish, use), agreed with provincial data and IT partners.",
        "A big-data assessment of LiDAR and remote sensing sources, backed by live storage tests.",
        "An old-growth analysis tool and dashboard for the provincial reporting platform (in progress).",
        "An interactive, question-led portal prototype. Every figure in it is re-checked by independent scripts."
      ],
      outcome: [
        "A roadmap the client can act on: what to build, where it runs and who owns each step.",
        "Decision documents and briefings for executives, written in plain language."
      ],
      tools: ["Python", "GDAL", "ArcGIS Pro", "ArcGIS Online", "ArcGIS Hub", "Data architecture", "Web development"]
    },
    {
      id: "mpbecon",
      slug: "mountain-pine-beetle-treatment-economics",
      title: "Economics of mountain pine beetle treatments in northern BC",
      status: "current",
      years: "2026",
      sectors: ["forests"],
      role: "Consultant, FutureSkill Lab · economic impact analysis",
      with: "BC Ministry of Forests",
      summary: "An estimate of the economic impacts of mountain pine beetle treatments in northern British Columbia, for the BC Ministry of Forests.",
      takeaway: "Under way: an estimate of what beetle treatments in northern B.C. cost and what they protect, so the province can weigh where and how much to treat.",
      metric: { value: "Northern BC", label: "beetle treatment economics" },
      challenge: "The province treats mountain pine beetle infestations in northern British Columbia. Treatment has a cost, and deciding where and how much to treat needs an estimate of what the treatments cost and what they protect.",
      did: [
        "An estimate of the economic impacts of mountain pine beetle treatments in northern British Columbia.",
        "Builds on earlier work: the estimate of what insect pests cost Prairie farmers, mountain pine beetle outbreak models and the BC Bark Beetle Data Hub."
      ],
      outcome: [
        "Project under way. Results will be added here when they can be shared."
      ],
      tools: ["Economic analysis", "R", "ArcGIS Pro"]
    },
    {
      id: "watershed",
      slug: "drinking-water-watershed-forest-health-hub",
      title: "Forest health data hub for Greater Victoria's water supply",
      status: "current",
      years: "2026-2027",
      sectors: ["watersheds", "forests"],
      role: "Lead developer · forest health portal and satellite monitoring",
      with: "Capital Regional District (Greater Victoria Water Supply Area), with UBC's Forest Insect Disturbance Ecology Lab",
      summary: "A forest health portal for the Capital Regional District's drinking-water watersheds, bringing two decades of monitoring records together with satellite change detection.",
      takeaway: "Under way: two decades of forest health records and a satellite canopy record back to 1986 in one portal, so watershed managers can see where forest health is changing without GIS software.",
      metric: { value: "Since 1986", label: "satellite canopy-change record" },
      challenge: "The forests that protect a regional drinking-water supply face insect outbreaks, drought and disease. Two decades of monitoring data sat in separate files and formats, out of easy reach of the people managing the watershed.",
      did: [
        "Forest inventory, ecosystem mapping and forest health survey records, brought together in one decision-ready portal.",
        "A tested Python tool that computes satellite vegetation indices (NDVI, EVI, NBR) from Landsat and Sentinel-2 in Google Earth Engine.",
        "Canopy change detection since 1986, and crown browning hotspots from colour-infrared orthophotos.",
        "A draft stand watch list for field checks, combining forest health signals, terrain stability and distance to water."
      ],
      outcome: [
        "Watershed managers will see where forest health is changing, and where to look next, without GIS software.",
        "Designed so in-house staff can repeat the update every year."
      ],
      tools: ["Python", "Google Earth Engine", "Landsat", "Sentinel-2", "ArcGIS Pro", "ArcGIS Online", "Dashboards"]
    },
    {
      id: "holobiont",
      slug: "bark-beetle-holobiont-climate",
      title: "Climate and the bark beetle holobiont",
      status: "current",
      years: "Ongoing",
      sectors: ["research", "forests"],
      role: "Lead author · species distribution models and fungal thermal limits",
      with: "Allan Carroll (University of British Columbia) and the Canadian Forest Service",
      summary: "Where the mountain pine beetle could spread as the climate warms, once the heat and cold limits of its two fungal partners are taken into account.",
      takeaway: "A model of the beetle alone shows its habitat growing by about 180,000 to 310,000 km² by 2100. Adding the heat and cold limits of its two fungi suggests outbreak range may contract in parts of the US Rockies and western boreal Alberta.",
      numbers: [{ value: "0.72-0.79", label: "mean true skill statistic on validation data" }, { value: "~180,000 km²", label: "more beetle habitat by 2100 under SSP2-4.5" }, { value: "~310,000 km²", label: "more beetle habitat by 2100 under SSP5-8.5" }],
      image: "assets/media/figs/mpb-holobiont-cover.jpg",
      metric: { value: "Beetle + 2 fungi", label: "thermal limits combined" },
      challenge: "Mountain pine beetle outbreaks depend on two fungi that the beetle carries from tree to tree and that feed its developing brood. The fungi tolerate heat and cold differently from the beetle and from each other, so a model that maps the beetle alone can overstate where outbreaks will be possible as the climate warms.",
      did: [
        "Ensemble species distribution models (GLM, GAM, MARS, GBM and random forest) for the beetle across the range of its North American pine hosts.",
        "Projected beetle habitat for 2011-2040, 2041-2070 and 2071-2100 under a middle (SSP2-4.5) and a high (SSP5-8.5) emissions scenario.",
        "Mapped the fungal limits from daily weather simulated in BioSIM: at least 5 growing-season days above 32°C, beyond the heat tolerance of _Grosmannia clavigera_, and at least 7 winter days below -20°C, beyond the cold tolerance of _Ophiostoma montium_.",
        "Overlaid those limits on the beetle's projected range to find where the beetle and its fungi match and where they part ways."
      ],
      outcome: [
        "The models match the beetle's current range with a mean true skill statistic of 0.72-0.79 on validation data, where 1 is a perfect match and 0 is no better than chance. Scores like this can run high when validation records sit close to the ones used for fitting.",
        "For the beetle alone, suitable habitat grows by about 180,000 km² by 2100 under SSP2-4.5 and by about 310,000 km² under SSP5-8.5, mostly to the north.",
        "With the fungal limits added, outbreak range may contract in the US Rocky Mountains (Wyoming, Colorado and Utah) and in western boreal Alberta, and spread east into boreal jack pine may be more limited than expected.",
        "Manuscript in preparation with Allan Carroll (UBC) and the Canadian Forest Service. Related work was presented at IUFRO 2022 in Lisbon."
      ],
      tools: ["R", "biomod2", "Ensemble SDMs", "BioSIM", "ClimateNA", "ArcGIS Pro"]
    },
    {
      id: "bbhub",
      slug: "bc-bark-beetle-data-hub",
      title: "BC Bark Beetle Data Hub, portal and field apps",
      status: "completed",
      years: "2022-2025",
      sectors: ["forests"],
      role: "Designer and lead developer",
      with: "BC Ministry of Forests, Office of the Chief Forester",
      summary: "A province-wide platform that brings machine-learning outbreak risk to forest planners and licensees.",
      takeaway: "Machine-learning outbreak risk reached district planners and licensees across B.C. through one data hub, a public portal and field survey apps.",
      metric: { value: "Province-wide", label: "forest health platform" },
      challenge: "Bark beetle outbreaks affect B.C.'s timber supply across the province, but the people planning at district and landscape scale did not have up-to-date risk information.",
      did: [
        "Designed and built the data hub, a public-facing portal and field survey applications.",
        "Delivered machine-learning outbreak risk indices to district-level planners and licensees.",
        "Built automated pipelines joining legacy provincial forest health records with new data streams and remote sensing products."
      ],
      outcome: [
        "District planners and licensees across the province could open the same outbreak risk maps in one place, and crews could send field surveys to it from a phone.",
        "Featured in BC Forest Professional (2023 and 2025).",
        "Poster at the Esri User Conference, San Diego (2024), and a talk at the 7th Annual Bark Beetle Summit (2023)."
      ],
      tools: ["ArcGIS Online", "ArcGIS Hub", "Survey123", "Python", "R", "Machine learning"]
    },
    {
      id: "forecast",
      slug: "forest-health-risk-forecasting",
      title: "Forest health risk forecasting for British Columbia",
      status: "completed",
      years: "2022-2025",
      sectors: ["forests", "research"],
      role: "Research climatologist and data analyst",
      with: "BC Ministry of Forests · University of British Columbia",
      summary: "Early-warning and climate-change forecasts of forest pest outbreaks for provincial forest health planning.",
      takeaway: "Planners got an early-warning model for forest pest outbreaks, and climate range forecasts for five or more forest insects for B.C.'s Forest Health Action Plans.",
      numbers: [{ value: "5+", label: "forest insect species forecast" }, { value: "4", label: "disturbances whose interactions were measured" }],
      metric: { value: "Early warning", label: "forest pest outbreak model" },
      challenge: "Forest health planners need warning before an outbreak, not after, and an idea of how climate change will move the threats.",
      did: [
        "Built a time-series k-nearest-neighbour model for forest pest outbreaks.",
        "Forecast climate-driven range shifts for five or more forest insect species under SSP2-4.5 and SSP5-8.5, for B.C.'s Forest Health Action Plans.",
        "Measured how bark beetles, fire, drought and defoliators interact, to support cumulative effects assessment.",
        "Modelled western balsam bark beetle dynamics in a warming climate."
      ],
      outcome: [
        "An early-warning model for forest pest outbreaks, and range forecasts for five or more forest insects, delivered to provincial forest health planners.",
        "Supported by two BC Ministry of Forests grants (CAD $60,000 and $50,000)."
      ],
      tools: ["R", "Python", "k-nearest neighbours", "Climate scenarios", "Statistical modelling"]
    },
    {
      id: "cost",
      slug: "crop-insect-pest-cost-canada",
      title: "What insect pests cost Prairie farmers",
      status: "completed",
      years: "2023-2025",
      sectors: ["agriculture", "research"],
      role: "Lead author",
      with: "Agriculture and Agri-Food Canada",
      summary: "The first published estimate of what insect pests cost Prairie farmers in total, with the data gaps that limit it.",
      takeaway: "Insect pests cost Prairie farmers about $204 million in an average year. Flea beetles, grasshoppers, cutworms and lygus bugs lead the list.",
      metric: { value: "~$204M", label: "in an average year, on the Prairies" },
      challenge: "There was no estimate of what insect pests cost Prairie agriculture in total. Key pests had no survey or no economic threshold, and nobody kept records of the area affected or treated.",
      did: [
        "Estimated the cost of each pest from ten years of annual reports (2015 to 2024) in the minutes of the Western Committee on Crop Pests.",
        "Identified structural gaps in how economic thresholds are calculated, and set out which records would improve the estimate."
      ],
      outcome: [
        "About CAD $204 million a year, published in the Canadian Journal of Plant Science (2025).",
        "The estimate rests on reported scores and assumed values, so it is approximate. The paper asks for standard pest reports, so the next one is firmer and research money can go where the losses are.",
        "Covered by The Western Producer and Top Crop Manager."
      ],
      tools: ["Economic analysis", "Literature synthesis"]
    },
    {
      id: "cropsdm",
      slug: "invasive-crop-pest-risk-north-america",
      title: "Invasive crop pest risk across North America",
      status: "completed",
      years: "2022-2025",
      sectors: ["agriculture", "research"],
      role: "Co-principal investigator · modelling lead",
      with: "Agriculture and Agri-Food Canada · University of Saskatchewan · Western Grains Research Foundation",
      summary: "Ensemble species distribution models for new and emerging pests of canola, cereals and pulses.",
      takeaway: "The work mapped where cabbage stem flea beetle and pollen beetle could establish in North American canola, and how far a newly invasive cereal aphid could spread. It is published in three journals.",
      numbers: [{ value: "4", label: "pest species modelled" }, { value: "3", label: "papers published" }],
      metric: { value: "$253K", label: "WGRF research grant" },
      challenge: "New pests are arriving in North American canola and cereal regions. Growers need to know where they could establish before they do.",
      did: [
        "Ensemble models for cabbage stem flea beetle and pollen beetle in North American canola regions.",
        "Predicted the range expansion of a newly invasive cereal aphid, _Metopolophium festucae cerealium_.",
        "Global pea aphid habitat suitability under climate change, then added thermal tolerance limits to the models."
      ],
      outcome: [
        "Papers in the Journal of Economic Entomology, Crop Protection and Climate Change Ecology.",
        "Mentored a University of Saskatchewan graduate researcher through the pea aphid work."
      ],
      tools: ["R", "biomod2", "MaxEnt", "Random forest", "Boosted regression trees", "CMIP climate ensembles"]
    },
    {
      id: "dodm",
      slug: "dynamic-outbreak-distribution-models",
      title: "Dynamic outbreak distribution models",
      status: "completed",
      years: "2020-2024",
      sectors: ["forests", "research"],
      role: "Principal investigator · lead author",
      with: "University of British Columbia · fRI Research (Federal-Provincial Mountain Pine Beetle Research Program)",
      summary: "Models that estimate where insect outbreaks are most likely, year by year, and not only where a species could live.",
      takeaway: "Models that follow the climate and the trees year by year estimate where mountain pine beetle and western spruce budworm outbreaks are most likely, not only where the insects could live.",
      numbers: [{ value: "2", label: "species modelled" }, { value: "2", label: "papers in Ecological Modelling" }],
      metric: { value: "Year by year", label: "outbreak likelihood maps" },
      challenge: "Standard species distribution models show where a species could live. Managers dealing with outbreak insects need to know where outbreaks will happen next.",
      did: [
        "Dynamic distribution model for mountain pine beetle, including its potential spread into Canada's boreal forest.",
        "A dynamic outbreak distribution model (DODM) for the western spruce budworm, built from decades of aerial survey records of where outbreaks were and were not found.",
        "Combined remote sensing, phenology and machine learning."
      ],
      outcome: [
        "For mountain pine beetle, the dynamic model predicted better on independent test data than a standard one that treats the climate as fixed (2023 paper).",
        "For budworm, the best predictor was whether larvae emerge in spring just as the buds open (2024 paper).",
        "Two papers in Ecological Modelling (2023, 2024).",
        "CAD $180,000 research grant as principal investigator, with Allan Carroll."
      ],
      tools: ["R", "Machine learning", "Remote sensing", "Phenology models"]
    },
    {
      id: "oldgrowth",
      slug: "old-growth-deferral-analysis",
      title: "Ancient rainforest and old-growth deferral analysis",
      status: "completed",
      years: "Postdoctoral work",
      sectors: ["forests"],
      role: "GIS and Python data processing lead",
      with: "University of British Columbia, with the BC Ministry of Forests",
      summary: "Large-scale vector data cleaning and reconciliation for B.C.'s ancient rainforest and old-growth deferral analysis.",
      takeaway: "More than 1.35 million spatial features were cleaned and reconciled into validated layers for the Ministry's old-growth deferral work.",
      metric: { value: "1.35M+", label: "features reconciled" },
      challenge: "Old-growth deferral decisions rest on very large spatial datasets that have to agree with each other before anyone can rely on them.",
      did: [
        "Cleaned and reconciled vector layers with more than 1.35 million features.",
        "Delivered validated GeoPackage outputs in BC Albers (EPSG:3005)."
      ],
      outcome: [
        "Validated analysis-ready layers for the Ministry's old-growth work."
      ],
      tools: ["Python", "GeoPandas", "ArcGIS Pro", "GeoPackage"]
    },
    {
      id: "biosafe",
      slug: "biosafe-forest-invader-risk-mapping",
      title: "bioSAFE: risk mapping for forest invaders",
      status: "completed",
      years: "2017-2020",
      sectors: ["research", "forests"],
      role: "Doctoral researcher",
      with: "University of British Columbia · INRIA (France) · Mitacs",
      summary: "Invasion risk maps for major forest invasive insects at regional, national and global scales: doctoral research in a national biosurveillance programme.",
      takeaway: "Invasion risk maps for major forest invaders such as the Asian gypsy moth, from global to regional scale, are published in four journals. The dissertation was nominated for the Governor General's Gold Medal.",
      metric: { value: "Global", label: "to regional invasion risk maps" },
      challenge: "Canada's forests face invaders like the Asian gypsy moth (now spongy moth). Biosurveillance needs to know where they could arrive, establish and spread.",
      did: [
        "Species distribution models for invasive insects and pathogens, with environmental, human and dispersal predictors.",
        "Tested whether invaders' climatic niches shift between their native and invaded ranges.",
        "Built a road-network spread model of human-mediated dispersal at INRIA, France.",
        "Assessed methods for determining female flight capability in Asian gypsy moth, and what it means for spread."
      ],
      outcome: [
        "Papers in Scientific Reports, Biological Invasions, Insects and Forests.",
        "PhD dissertation nominated for the Governor General's Gold Medal."
      ],
      tools: ["R", "MaxEnt", "Ensemble models", "GBIF", "Network models"]
    }
  ],

  /* ------------------------------------------------------------- PUBLICATIONS
     topic: "forest" | "agriculture" | "invasion" | "methods" | "ecology"
     note: optional text shown after the venue                               */
  publications: [
    { year: 2025, authors: "Srivastava, V., Wist, T., & Cárcamo, H.", title: "Prairie crop insect pests: how can we improve our economic impact estimate?", venue: "Canadian Journal of Plant Science, 105, 1-12", topic: "agriculture", doi: "10.1139/cjps-2025-0020" },
    { year: 2025, authors: "Wertman, D. L., Srivastava, V., & Wist, T. J.", title: "Evaluating the establishment potential of cabbage stem flea beetle and pollen beetle in canola-growing regions of North America using ensemble species distribution models", venue: "Journal of Economic Entomology, 118(3), 1281-1296", topic: "agriculture", doi: "10.1093/jee/toaf071" },
    { year: 2025, authors: "Adhikari, S., Srivastava, V.*, Wist, T., & Eigenbrode, S. D.", title: "Charting the course of invasion: ensemble species distribution models predict the range expansion of a newly invasive aphid pest, _Metopolophium festucae cerealium_, in North America", venue: "Crop Protection, 190, 107042", topic: "agriculture", note: "* shared first authorship", doi: "10.1016/j.cropro.2024.107042" },
    { year: 2024, authors: "Srivastava, V., Tai, R. A., Robert, A. J., & Carroll, A. L.", title: "A dynamic outbreak distribution model (DODM) for an irruptive folivore: the western spruce budworm", venue: "Ecological Modelling, 492, 110737", topic: "forest", doi: "10.1016/j.ecolmodel.2024.110737" },
    { year: 2024, authors: "Hartl, T., Srivastava, V., Prager, S., & Wist, T.", title: "Evaluating climate change scenarios on global pea aphid habitat suitability using species distribution models", venue: "Climate Change Ecology, 100084", topic: "agriculture", doi: "10.1016/j.ecochg.2024.100084" },
    { year: 2024, authors: "Sambaraju, K. R., Srivastava, V., Barker, B. S., Keena, M. A., Ormsby, M. D., & Carroll, A. L.", title: "Editorial: Forest insect invasions: risk mapping approaches and applications", venue: "Frontiers in Insect Science, 4", topic: "invasion", doi: "10.3389/finsc.2024.1378061" },
    { year: 2023, authors: "Srivastava, V., & Carroll, A. L.", title: "Dynamic distribution modelling using a native invasive species, the mountain pine beetle", venue: "Ecological Modelling, 482, 110409", topic: "forest", doi: "10.1016/j.ecolmodel.2023.110409" },
    { year: 2022, authors: "Wang, Q., Srivastava, V., Super, L., Wang, T., & El-Kassaby, Y. A.", title: "Tree regeneration on stumps in second-growth temperate rainforests of British Columbia, Canada", venue: "Global Ecology and Conservation, e02159", topic: "ecology", doi: "10.1016/j.gecco.2022.e02159" },
    { year: 2021, authors: "Srivastava, V., Keena, M. A., Maennickle, G. E., Griess, V. C., & Hamelin, R. C.", title: "Potential differences and methods of determining gypsy moth female flight capabilities: implications for the establishment and spread in novel habitats", venue: "Forests, 12(1), 103", topic: "invasion", doi: "10.3390/f12010103" },
    { year: 2021, authors: "Goodbody, T. R. H., Coops, N. C., Srivastava, V., Parsons, B., Kearney, S. P., Rickbeil, G. J. M., & Stenhouse, G. B.", title: "Mapping recreation and tourism use across grizzly bear recovery areas using social network data and maximum entropy modelling", venue: "Ecological Modelling, 440, 109377", topic: "ecology", doi: "10.1016/j.ecolmodel.2020.109377" },
    { year: 2020, authors: "Srivastava, V., Roe, A., Keena, M., Hamelin, R., & Griess, V. C.", title: "Oh, the places they will go: improving species distribution modelling for invasive forest pests in an uncertain world", venue: "Biological Invasions", topic: "methods", doi: "10.1007/s10530-020-02372-9" },
    { year: 2020, authors: "Liang, W., Tran, L., Grant, J., & Srivastava, V.", title: "Estimating invasion dynamics with geopolitical unit-level records: the optimal method depends on irregularity and stochasticity of spread", venue: "Sustainability, 12(20), 8526", topic: "methods", doi: "10.3390/su12208526" },
    { year: 2020, authors: "Srivastava, V., Liang, W., Keena, M. A., Roe, A. D., Hamelin, R. C., & Griess, V. C.", title: "Assessing niche shifts and conservatism by comparing the native and post-invasion niches of major forest invasive species", venue: "Insects, 11, 479", topic: "invasion", doi: "10.3390/insects11080479" },
    { year: 2020, authors: "Srivastava, V., Griess, V. C., & Keena, M. A.", title: "Assessing the potential distribution of Asian gypsy moth in Canada: a comparison of two methodological approaches", venue: "Scientific Reports, 10, 22", topic: "invasion", doi: "10.1038/s41598-019-57020-7" },
    { year: 2020, authors: "Lafond, V., Lingua, F., Lumnitz, S., Paradis, G., Srivastava, V., & Griess, V. C.", title: "Challenges and opportunities in developing decision support systems for risk assessment and management of forest invasive alien species", venue: "Environmental Reviews, 28(3), 218-245", topic: "invasion", doi: "10.1139/er-2019-0024" },
    { year: 2019, authors: "Srivastava, V., Lafond, V., & Griess, V. C.", title: "Species distribution models (SDM): applications, benefits and challenges in invasive species management", venue: "CAB Reviews, 14, 1-13", topic: "methods", doi: "10.1079/pavsnnr201914020" },
    { year: 2018, authors: "Srivastava, V., Griess, V. C., & Padalia, H.", title: "Mapping invasion potential using ensemble modelling: a case study on _Yushania maling_ in the Darjeeling Himalayas", venue: "Ecological Modelling, 385, 35-44", topic: "invasion", doi: "10.1016/j.ecolmodel.2018.07.001" },
    { year: 2018, authors: "Roe, A. D., Torson, A. S., Bilodeau, G., Bilodeau, P., Blackburn, G. S., … Srivastava, V., … & Paradis, G.", title: "Biosurveillance of forest insects: part I, integration and application of genomic tools to the surveillance of non-native forest insects", venue: "Journal of Pest Science, 1-20", topic: "invasion", doi: "10.1007/s10340-018-1027-4" },
    { year: 2018, authors: "Bilodeau, P., Roe, A. D., Bilodeau, G., Blackburn, G. S., Cui, M., … Srivastava, V., … & Paradis, G.", title: "Biosurveillance of forest insects: part II, adoption of genomic tools by end-user communities and barriers to integration", venue: "Journal of Pest Science, 1-12", topic: "invasion", doi: "10.1007/s10340-018-1001-1" },
    { year: 2015, authors: "Padalia, H., Srivastava, V., & Kushwaha, S. P. S.", title: "How climate change might influence the potential distribution of the weed bushmint (_Hyptis suaveolens_)?", venue: "Environmental Monitoring and Assessment, 187(4), 210", topic: "invasion", doi: "10.1007/s10661-015-4415-8" },
    { year: 2014, authors: "Padalia, H., Srivastava, V., & Kushwaha, S. P. S.", title: "Modeling potential invasion range of the alien invasive species _Hyptis suaveolens_ (L.) Poit. in India: comparison of MaxEnt and GARP", venue: "Ecological Informatics, 22, 36-43", topic: "methods", doi: "10.1016/j.ecoinf.2014.04.002" },
    { year: "In review", authors: "Hartl, T., Srivastava, V.*, Prager, S., & Wist, T.", title: "Integrating thermal tolerance constraints into species distribution models: predicting climate change impacts on pea aphid habitat suitability in North America", venue: "Manuscript in review", topic: "agriculture", note: "* shared first authorship" }
  ],

  /* ------------------------------------------------------------------ GRANTS
     Amounts in CAD. Secured as principal or co-investigator.       */
  grants: [
    { years: "2025-28", funder: "Agriculture Development Fund (Saskatchewan)", title: "Forecasting prairie crop pest impacts; IRIS", amount: 320000 },
    { years: "2022-25", funder: "Western Grains Research Foundation", title: "High-priority invasive species range expansion", amount: 253000 },
    { years: "2021-23", funder: "Federal-Provincial MPB Research Program (fRI Research)", title: "Mountain pine beetle boreal invasion potential", amount: 180000 },
    { years: "2023-25", funder: "BC Ministry of Forests", title: "Bark beetle, fire, drought and defoliator synergies", amount: 60000 },
    { years: "2023-25", funder: "BC Ministry of Forests", title: "Western balsam bark beetle dynamics", amount: 50000 },
    { years: "2018", funder: "Mitacs Globalink", title: "Computer-assisted risk models for forest invaders", amount: 7595 }
  ],

  /* ---------------------------------------------------------------- TIMELINE */
  timeline: [
    { years: "2026", title: "FutureSkill Lab Ltd. incorporated", org: "British Columbia, Canada", text: "The consulting practice (since 2025) becomes a B.C. corporation.", kind: "lab" },
    { years: "2026-present", title: "Research Associate", org: "University of British Columbia", text: "Bark beetle outbreak modelling with Allan Carroll, and pest risk modelling for IRIS; course assistance and special lectures.", kind: "academic" },
    { years: "2025-present", title: "Principal Consultant", org: "FutureSkill Lab", text: "Spatial ecology and geospatial analytics for provincial and research clients.", kind: "lab" },
    { years: "2024-2025", title: "Adjunct Professor, Faculty of Forestry", org: "University of British Columbia", text: "Supervised a PhD candidate; assisted in Biotic Disturbances and Advanced Insect Ecology with special lectures.", kind: "academic" },
    { years: "2023-2025", title: "Postdoctoral Research Scientist (part-time)", org: "Agriculture and Agri-Food Canada", text: "Prairie pest risk models, the national pest-cost estimate and the start of IRIS.", kind: "gov" },
    { years: "2022-2025", title: "Research Climatologist & Data Analyst", org: "BC Ministry of Forests, Office of the Chief Forester", text: "BC Bark Beetle Data Hub and a forest pest early-warning model.", kind: "gov" },
    { years: "2020-2023", title: "Postdoctoral Researcher", org: "University of British Columbia", text: "Dynamic outbreak models for mountain pine beetle and western spruce budworm. Honorary Research Associate, 2023-2024.", kind: "academic" },
    { years: "2017-2020", title: "PhD, Forest Ecology & Applied Machine Learning", org: "University of British Columbia · bioSAFE", text: "Invasive forest pest risk models; visiting researcher at INRIA, France (2018).", kind: "academic" },
    { years: "2013-2016", title: "Instructor, School of Agriculture", org: "Lovely Professional University, India", text: "Forest inventory, silviculture, ecology, remote sensing and GIS.", kind: "academic" },
    { years: "2011-2013", title: "MTech, Remote Sensing & GIS (Forestry and Ecology)", org: "Indian Institute of Remote Sensing (ISRO)", text: "Graduated with distinction; ensemble invasion models in the eastern Himalayas.", kind: "academic" },
    { years: "2007-2011", title: "BSc, Forestry", org: "H.N.B. Garhwal Central University, India", text: "First class.", kind: "academic" }
  ]
};
