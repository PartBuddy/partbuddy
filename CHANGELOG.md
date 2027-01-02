# Changelog

## [0.3.22](https://github.com/PartBuddy/partbuddy/compare/v0.3.21...v0.3.22) (2027-01-02)


### Bug Fixes

* **assistant:** tell the assistant how to take a whole call back ([#1087](https://github.com/PartBuddy/partbuddy/issues/1087)) ([3245640](https://github.com/PartBuddy/partbuddy/commit/324564039fe3311b7453d2f65ed5853a43e536fc))
* **viewer:** keep what is picked when a click with Ctrl misses ([#1089](https://github.com/PartBuddy/partbuddy/issues/1089)) ([9fc4302](https://github.com/PartBuddy/partbuddy/commit/9fc4302da688844758e1542553f849899f4550ab))
* **viewer:** keep what is picked when a note is saved ([#1086](https://github.com/PartBuddy/partbuddy/issues/1086)) ([ed8c4f0](https://github.com/PartBuddy/partbuddy/commit/ed8c4f02845beeaf0aabb257f13f788d34f56aaa))

## [0.3.21](https://github.com/PartBuddy/partbuddy/compare/v0.3.20...v0.3.21) (2027-01-02)


### Features

* **measure:** show how thick the wall is at a point ([#1052](https://github.com/PartBuddy/partbuddy/issues/1052)) ([d29bc61](https://github.com/PartBuddy/partbuddy/commit/d29bc611260ceaef0b13026d5fc13a5754acd80d))
* **solidcraft:** recommend SolidCraft 0.80.0 ([#1083](https://github.com/PartBuddy/partbuddy/issues/1083)) ([14e58ee](https://github.com/PartBuddy/partbuddy/commit/14e58ee50e95e5b2f387b17b6cccd814d9de50bd))
* **structure:** give bodies a colour and each colour its own filament slot ([#1055](https://github.com/PartBuddy/partbuddy/issues/1055)) ([c76fb44](https://github.com/PartBuddy/partbuddy/commit/c76fb44b3c77e371bc344ae6fb029e131e55c3fd))
* **viewer:** put a picked face's tools in the project panel ([#1049](https://github.com/PartBuddy/partbuddy/issues/1049)) ([3beb92f](https://github.com/PartBuddy/partbuddy/commit/3beb92f8913f5659167e6f6a96fe34cfbdd93516))
* **viewer:** set patterns and logos on the face and show what will be built ([#1060](https://github.com/PartBuddy/partbuddy/issues/1060)) ([c3b0a69](https://github.com/PartBuddy/partbuddy/commit/c3b0a698a7cffb78c93026c2af2fa0d4339dc637))
* **viewer:** show bodies as printed in their filament ([#1065](https://github.com/PartBuddy/partbuddy/issues/1065)) ([2ac3750](https://github.com/PartBuddy/partbuddy/commit/2ac37503650cf76d17f26d201566ddf4b9941aad))


### Bug Fixes

* **assistant:** go back for an assumed size only once in a conversation ([#1063](https://github.com/PartBuddy/partbuddy/issues/1063)) ([f4e663c](https://github.com/PartBuddy/partbuddy/commit/f4e663c3b6cafa03c8ec0c64a85c02daf599f123))
* **assistant:** keep the Go on a plan after a restart ([#1076](https://github.com/PartBuddy/partbuddy/issues/1076)) ([ad9fa90](https://github.com/PartBuddy/partbuddy/commit/ad9fa9036831f88dc7c819118ab7a78f23a8d694))
* **assistant:** keep the measuring sheet right after the ready-to-print check ([#1045](https://github.com/PartBuddy/partbuddy/issues/1045)) ([7e3ac83](https://github.com/PartBuddy/partbuddy/commit/7e3ac8313953d3cc5c8564ab1ab34d22848e9f7b))
* **assistant:** know the user's answers again after a restart ([#1064](https://github.com/PartBuddy/partbuddy/issues/1064)) ([e1693c8](https://github.com/PartBuddy/partbuddy/commit/e1693c8742021856e7e26c4976b51c9f7c2fea5e))
* **assistant:** name the model that builds once a part with bodies is open ([#1066](https://github.com/PartBuddy/partbuddy/issues/1066)) ([0b0eb65](https://github.com/PartBuddy/partbuddy/commit/0b0eb651e567015164d6e9d1a4bb7f28fccdd07f))
* **assistant:** place the new commands of SolidCraft 0.80 ([#1069](https://github.com/PartBuddy/partbuddy/issues/1069)) ([d351d62](https://github.com/PartBuddy/partbuddy/commit/d351d628e666a26d0c6029e8aad6884fa221dbe2))
* **autosave:** count a build that SolidCraft may take back as a change ([#1072](https://github.com/PartBuddy/partbuddy/issues/1072)) ([9751254](https://github.com/PartBuddy/partbuddy/commit/9751254001f6b534e76d075cd1a9b35119c1dc92))
* **ci:** fail at once on a lint error ([#1073](https://github.com/PartBuddy/partbuddy/issues/1073)) ([23525af](https://github.com/PartBuddy/partbuddy/commit/23525affce3a29f321d89326c0a58bd38dc1cd12))
* **local:** find a model loaded in the Strata desktop app ([#1048](https://github.com/PartBuddy/partbuddy/issues/1048)) ([334c0d7](https://github.com/PartBuddy/partbuddy/commit/334c0d76c5248fa48f1b68fd08b24c23cd811ad9))
* **scan:** close the hull of a small rough scan at the opening ([#1056](https://github.com/PartBuddy/partbuddy/issues/1056)) ([289a66d](https://github.com/PartBuddy/partbuddy/commit/289a66d0ef2ffdecec3df0609b6db35a5962958e))
* **scan:** keep the thing out of the wall of its pocket and always say its room ([#1058](https://github.com/PartBuddy/partbuddy/issues/1058)) ([f3b6519](https://github.com/PartBuddy/partbuddy/commit/f3b651980c04d705811eb3291fbc251c3541c9b9))
* **scan:** leave no hull behind when a pocket is refused ([#1062](https://github.com/PartBuddy/partbuddy/issues/1062)) ([a7083e8](https://github.com/PartBuddy/partbuddy/commit/a7083e88257867babac7b062b1ded14d3dcf5c8b))
* **scan:** take the warning back once a scan's place is known again ([#1053](https://github.com/PartBuddy/partbuddy/issues/1053)) ([0682fbd](https://github.com/PartBuddy/partbuddy/commit/0682fbd38c2b50077285a990657108130f04a25e))
* **shell:** leave the logo without a fill while the start page is open ([#1047](https://github.com/PartBuddy/partbuddy/issues/1047)) ([5448e39](https://github.com/PartBuddy/partbuddy/commit/5448e391d57e56f5ed77559f8128f337e762d4d2))
* **shell:** say in the status bar that the material is the print check's ([#1067](https://github.com/PartBuddy/partbuddy/issues/1067)) ([0a20f62](https://github.com/PartBuddy/partbuddy/commit/0a20f620dc476df0ccded9d0d48c3f528356f9fc))
* **solidcraft:** never take a stopped run for a finished one ([#1080](https://github.com/PartBuddy/partbuddy/issues/1080)) ([2c5d270](https://github.com/PartBuddy/partbuddy/commit/2c5d27099945dc233dd5653b0e201ae745aa78fe))
* **ui:** close a menu with one Esc while a tooltip shows ([#1054](https://github.com/PartBuddy/partbuddy/issues/1054)) ([ec35700](https://github.com/PartBuddy/partbuddy/commit/ec357008eb6d5b2cfa81564224e74fe7dab560a5))
* **viewer:** give logos an icon that matches the one of texts ([#1081](https://github.com/PartBuddy/partbuddy/issues/1081)) ([1ca0f49](https://github.com/PartBuddy/partbuddy/commit/1ca0f49361df39fbedb40ccc5817d0b229e2a188))
* **viewer:** keep the fibres of light carbon from shimmering ([#1075](https://github.com/PartBuddy/partbuddy/issues/1075)) ([f697b43](https://github.com/PartBuddy/partbuddy/commit/f697b431ace028418ab132d3cc74f74ad85d8939))
* **viewer:** play a joint on from the touch it stopped at ([#1061](https://github.com/PartBuddy/partbuddy/issues/1061)) ([d6f6eb6](https://github.com/PartBuddy/partbuddy/commit/d6f6eb69d00eb08ea36e5764813d87af96b421b2))
* **viewer:** show every dimension label on a busy computer ([#1079](https://github.com/PartBuddy/partbuddy/issues/1079)) ([85c56f2](https://github.com/PartBuddy/partbuddy/commit/85c56f266dd0a9a978c0428416d64ca4750c2569))
* **viewer:** take every joint back to as designed ([#1044](https://github.com/PartBuddy/partbuddy/issues/1044)) ([c928911](https://github.com/PartBuddy/partbuddy/commit/c9289117a65b1b3c1070ceb289a51cea69b22ca3))


### Performance

* **scan:** lay several scans on each other in less time ([#1057](https://github.com/PartBuddy/partbuddy/issues/1057)) ([8785e05](https://github.com/PartBuddy/partbuddy/commit/8785e056640c77cffdccad3b389ee3a23ed8aff5))
* **scan:** work out the fit hull of a scan in less time ([#1043](https://github.com/PartBuddy/partbuddy/issues/1043)) ([2b94919](https://github.com/PartBuddy/partbuddy/commit/2b949192644c572e3c9b87a9cdba91f953fcd6a2))

## [0.3.20](https://github.com/PartBuddy/partbuddy/compare/v0.3.19...v0.3.20) (2027-01-01)


### Features

* **assistant:** a size measured on the sheet goes into its parameter ([#962](https://github.com/PartBuddy/partbuddy/issues/962)) ([da6ab72](https://github.com/PartBuddy/partbuddy/commit/da6ab7202ebe0cb62ccbb5050c245469e90af0c1))
* **assistant:** ask when a measured size is just off a usual one ([#953](https://github.com/PartBuddy/partbuddy/issues/953)) ([4b0768e](https://github.com/PartBuddy/partbuddy/commit/4b0768e26d567ec395ab3a37d28cd8c28911fbb1))
* **assistant:** point to drawer insert, wall and smoothing of a scan ([#957](https://github.com/PartBuddy/partbuddy/issues/957)) ([515fc12](https://github.com/PartBuddy/partbuddy/commit/515fc12c0ac8c81f6845f2959a44430a34ad49c5))
* **assistant:** rebuild downloaded models with the sizes their designer meant ([#918](https://github.com/PartBuddy/partbuddy/issues/918)) ([6d27cfc](https://github.com/PartBuddy/partbuddy/commit/6d27cfc829c6a7d654eb415670aa4465878f0bcb))
* **assistant:** rebuild free forms of a scan ([#958](https://github.com/PartBuddy/partbuddy/issues/958)) ([d219a32](https://github.com/PartBuddy/partbuddy/commit/d219a32375550d39f4c3348981e72b2c707ad57a))
* **assistant:** show the sizes to measure as dimension lines on the model ([#1036](https://github.com/PartBuddy/partbuddy/issues/1036)) ([cf01a6d](https://github.com/PartBuddy/partbuddy/commit/cf01a6db1a7bb6727ca3b04c27d3748d279491d4))
* **assistant:** tell how far a standing part leans before it tips over ([#919](https://github.com/PartBuddy/partbuddy/issues/919)) ([436120f](https://github.com/PartBuddy/partbuddy/commit/436120fa0203010d1185a640546cab6cc4dd6d80))
* **check:** assumed sizes keep the print check yellow until confirmed ([#960](https://github.com/PartBuddy/partbuddy/issues/960)) ([263fb88](https://github.com/PartBuddy/partbuddy/commit/263fb889aa5e5f0f4393f641fd04df7d6f4b2bcf))
* **parameters:** link the source of a value in its row ([#951](https://github.com/PartBuddy/partbuddy/issues/951)) ([0d7cb55](https://github.com/PartBuddy/partbuddy/commit/0d7cb5570f016140507f91213f7f62f72d2e2d8b))
* **scan:** a fast lasso that adds up, lets the view turn, and answers to Delete ([#981](https://github.com/PartBuddy/partbuddy/issues/981)) ([44c3b3c](https://github.com/PartBuddy/partbuddy/commit/44c3b3cbd910a30ec9586632a41a0745dd70a6f5))
* **scan:** a wall for a thin scan of one side ([#947](https://github.com/PartBuddy/partbuddy/issues/947)) ([8638700](https://github.com/PartBuddy/partbuddy/commit/86387009b2ec2472042250bfa959588a5171b4f9))
* **scan:** ask which part of a 3MF is the template ([#917](https://github.com/PartBuddy/partbuddy/issues/917)) ([c0c0ed9](https://github.com/PartBuddy/partbuddy/commit/c0c0ed9ffd4c9d54c085ff703977e0483c2917fb))
* **scan:** click the part and everything else is marked to go ([#983](https://github.com/PartBuddy/partbuddy/issues/983)) ([351d490](https://github.com/PartBuddy/partbuddy/commit/351d490a6a3a21093d6b3e07f8368bd67906db43))
* **scan:** close the scan panel once the assistant builds, so the part is seen ([#1019](https://github.com/PartBuddy/partbuddy/issues/1019)) ([8c3cb61](https://github.com/PartBuddy/partbuddy/commit/8c3cb61ebe13bf8165a61e6ff0ef1861a1d6dc00))
* **scan:** drawer insert from a tool's outline ([#945](https://github.com/PartBuddy/partbuddy/issues/945)) ([ee85f24](https://github.com/PartBuddy/partbuddy/commit/ee85f2421409bebbab7b059cf8fa07ddabe444c5))
* **scan:** fill the holes of a scan as the surface round them bends ([#926](https://github.com/PartBuddy/partbuddy/issues/926)) ([fa204d6](https://github.com/PartBuddy/partbuddy/commit/fa204d62f429317f939bfd15e098e52d13b136be))
* **scan:** hand a finished scan to the chat, where the assistant knows its size and state ([#990](https://github.com/PartBuddy/partbuddy/issues/990)) ([e3ba537](https://github.com/PartBuddy/partbuddy/commit/e3ba537dff3104044a19d650b0f510659bd33c2a))
* **scan:** join two scans without crumbs at sharp edges ([#932](https://github.com/PartBuddy/partbuddy/issues/932)) ([13eddd0](https://github.com/PartBuddy/partbuddy/commit/13eddd094843de726dd6634958be215eaccc13a1))
* **scan:** lay and merge more than two scans at once ([#934](https://github.com/PartBuddy/partbuddy/issues/934)) ([f5daeb2](https://github.com/PartBuddy/partbuddy/commit/f5daeb217eff8271b2038f6ea1eeee31fb80e630))
* **scan:** load a downloaded 3MF as a template in its own unit ([#916](https://github.com/PartBuddy/partbuddy/issues/916)) ([fd0bd7e](https://github.com/PartBuddy/partbuddy/commit/fd0bd7e8448a65dc0d7ebbb2b1cbba768a9b7b8d))
* **scan:** make a surface of a scan that holds only points ([#925](https://github.com/PartBuddy/partbuddy/issues/925)) ([6a22d6c](https://github.com/PartBuddy/partbuddy/commit/6a22d6c12b619a51e8e3d9106b3dfc4872242b82))
* **scan:** merge two scans of a part from both sides ([#922](https://github.com/PartBuddy/partbuddy/issues/922)) ([4a4d13c](https://github.com/PartBuddy/partbuddy/commit/4a4d13c4fb652e80fd8dd79cd7c114d99cd293fd))
* **scan:** one guided panel leads all scans from cleaning to a finished part ([#988](https://github.com/PartBuddy/partbuddy/issues/988)) ([efc96f2](https://github.com/PartBuddy/partbuddy/commit/efc96f205818c86813f5056a782a390dd7129aaa))
* **scan:** rebuild a free form of a scan as a body ([#946](https://github.com/PartBuddy/partbuddy/issues/946)) ([955fdf3](https://github.com/PartBuddy/partbuddy/commit/955fdf3aab89a87a5ad96b1c1772495e84bca7f1))
* **scan:** save a scan as STL or 3MF, on wish with fewer triangles ([#924](https://github.com/PartBuddy/partbuddy/issues/924)) ([917e930](https://github.com/PartBuddy/partbuddy/commit/917e930f466bfa180739cd64af03ad45aeaf8778))
* **scan:** say after loading what a scan lacks, each with its button ([#927](https://github.com/PartBuddy/partbuddy/issues/927)) ([d6cc2d2](https://github.com/PartBuddy/partbuddy/commit/d6cc2d27fbc534b701fb652c24f7a52fcb9241ee))
* **scan:** say that a rebuilt download stays under its licence ([#920](https://github.com/PartBuddy/partbuddy/issues/920)) ([7efb383](https://github.com/PartBuddy/partbuddy/commit/7efb383fd072ffc8f53f1b0fb2281e5e8a53f707))
* **scan:** say that a scan is still being written when the window is closed ([#1017](https://github.com/PartBuddy/partbuddy/issues/1017)) ([00d4974](https://github.com/PartBuddy/partbuddy/commit/00d4974807d8aaf0a91123730d6f1bc9e18f61f6))
* **scan:** say what runs on a scan, not only that something does ([#996](https://github.com/PartBuddy/partbuddy/issues/996)) ([bf69e66](https://github.com/PartBuddy/partbuddy/commit/bf69e669d4e5dfb130f60746c1eee0f8b15e81b9))
* **scan:** show a scanned thing sitting in its stand ([#1029](https://github.com/PartBuddy/partbuddy/issues/1029)) ([47479f8](https://github.com/PartBuddy/partbuddy/commit/47479f85ec8d2d82c06cfce97fa1ac04006ba747))
* **scan:** show what was filled in a darker green that stands out without colour ([#1020](https://github.com/PartBuddy/partbuddy/issues/1020)) ([bf86a27](https://github.com/PartBuddy/partbuddy/commit/bf86a2798fccad8823579a3c1125d30c31b493b6))
* **scan:** smooth burrs and marker bumps, edges stay ([#948](https://github.com/PartBuddy/partbuddy/issues/948)) ([a8d870e](https://github.com/PartBuddy/partbuddy/commit/a8d870ee3544f1c58c06d7e75c27cae71700acae))
* **scan:** stand a finished holder on the table at the end of the turn ([#1035](https://github.com/PartBuddy/partbuddy/issues/1035)) ([9c5cc69](https://github.com/PartBuddy/partbuddy/commit/9c5cc692a8571a4e4d9e19c8cbd0a4414e675f40))
* **scan:** stand a scan up straight without a click ([#921](https://github.com/PartBuddy/partbuddy/issues/921)) ([ce6a14a](https://github.com/PartBuddy/partbuddy/commit/ce6a14a9cf988adae15d54f2e15c1c70c3a02558))
* **scan:** take an even layer off a scan that is too large ([#935](https://github.com/PartBuddy/partbuddy/issues/935)) ([2f05533](https://github.com/PartBuddy/partbuddy/commit/2f055337e6769f7e0a7cde31f5c4c0b805ec7b88))
* **scan:** the view says which scan is being read and that a step is running ([#974](https://github.com/PartBuddy/partbuddy/issues/974)) ([c59d165](https://github.com/PartBuddy/partbuddy/commit/c59d1656c5222c3be21184b0bde6fa5324946c5a))
* **solidcraft:** recommend SolidCraft 0.79.0 ([#1042](https://github.com/PartBuddy/partbuddy/issues/1042)) ([6091b3f](https://github.com/PartBuddy/partbuddy/commit/6091b3fcc234da4ade76d524a4301184e07d6b7b))
* **ui:** say what runs when an action takes longer ([#976](https://github.com/PartBuddy/partbuddy/issues/976)) ([5798154](https://github.com/PartBuddy/partbuddy/commit/5798154bd1587c7ac3591e91f0e30a221d6cd0b3))
* **viewer:** a fine solid view cube without a card ([#979](https://github.com/PartBuddy/partbuddy/issues/979)) ([1931767](https://github.com/PartBuddy/partbuddy/commit/193176776d341264dd64ec35354bd2421c5c1f03))
* **viewer:** pull a moving part in the view along its joint ([#944](https://github.com/PartBuddy/partbuddy/issues/944)) ([24995de](https://github.com/PartBuddy/partbuddy/commit/24995def6ae2216c403bb876fc6d551220c2a8d9))
* **viewer:** set web, rim, depth and shuffle of a pattern of openings ([#1037](https://github.com/PartBuddy/partbuddy/issues/1037)) ([1528118](https://github.com/PartBuddy/partbuddy/commit/15281189920f38ad9a9012d4c2555d0029985d2f))


### Bug Fixes

* **assembly:** a board put into the housing template goes in before the lid ([#964](https://github.com/PartBuddy/partbuddy/issues/964)) ([229eaf7](https://github.com/PartBuddy/partbuddy/commit/229eaf70ce166309972b89446f8bed7ad56c5995))
* **assistant:** keep a photo when another is sent within the same second ([#998](https://github.com/PartBuddy/partbuddy/issues/998)) ([fca6527](https://github.com/PartBuddy/partbuddy/commit/fca6527be018323a47cfd184b59008d2832d0f14))
* **assistant:** name the plan's button as it reads, fold refusals meant for the model ([#1041](https://github.com/PartBuddy/partbuddy/issues/1041)) ([575b6ed](https://github.com/PartBuddy/partbuddy/commit/575b6edf9c12abfbc086b7fd28abe630d8db95c0))
* **assistant:** place the commands of SolidCraft 0.79 and close a file argument ([#1026](https://github.com/PartBuddy/partbuddy/issues/1026)) ([fe5e668](https://github.com/PartBuddy/partbuddy/commit/fe5e6684bacdcafbaa40b2fea39ac266852dc912))
* **assistant:** say how an outside thread is built ([#940](https://github.com/PartBuddy/partbuddy/issues/940)) ([8c7e7a4](https://github.com/PartBuddy/partbuddy/commit/8c7e7a4a67d25cb0105478c91637facfdcc48b87))
* **assistant:** send a measuring sheet with nothing measured ([#1023](https://github.com/PartBuddy/partbuddy/issues/1023)) ([b0f2fa3](https://github.com/PartBuddy/partbuddy/commit/b0f2fa3aafb9b57e8adb27ae6cc179ffa56a7ae4))
* **assistant:** show every effort level a model offers ([#1040](https://github.com/PartBuddy/partbuddy/issues/1040)) ([d306ac6](https://github.com/PartBuddy/partbuddy/commit/d306ac6082f5332916cc07b7e472e9aa09246f8c))
* **assistant:** stop retrying a round that SolidCraft takes minutes to refuse ([#1022](https://github.com/PartBuddy/partbuddy/issues/1022)) ([8d30bc2](https://github.com/PartBuddy/partbuddy/commit/8d30bc22ddd185368aca9e4f139c91358e8952aa))
* **assistant:** wait for the running check before a turn is sent back ([#1031](https://github.com/PartBuddy/partbuddy/issues/1031)) ([52f729b](https://github.com/PartBuddy/partbuddy/commit/52f729b2c54ff45bba8a76ffc2624b2346bb6105))
* **check:** measure screw holes with a recess or a flush neighbour the right way ([#914](https://github.com/PartBuddy/partbuddy/issues/914)) ([96e672f](https://github.com/PartBuddy/partbuddy/commit/96e672fb02a13a8c4771283afebb98e90501d13e))
* **print-check:** keep what was not checked in sight when a finding is left out ([#985](https://github.com/PartBuddy/partbuddy/issues/985)) ([7205546](https://github.com/PartBuddy/partbuddy/commit/72055462618cc85d3320eb35916419ef0a906a9a))
* **print-check:** measure a rounded corner square to its edge ([#970](https://github.com/PartBuddy/partbuddy/issues/970)) ([ac188a0](https://github.com/PartBuddy/partbuddy/commit/ac188a0302f553040f136a30c5a62562c60a8aa8))
* **print-check:** the housing template's lid lies on it on purpose ([#954](https://github.com/PartBuddy/partbuddy/issues/954)) ([cb48a07](https://github.com/PartBuddy/partbuddy/commit/cb48a07d99ab6371b6816bbb3b7b200a2d339dc7))
* **print:** a moved or turned feature stays in the print check ([#949](https://github.com/PartBuddy/partbuddy/issues/949)) ([75fc5b8](https://github.com/PartBuddy/partbuddy/commit/75fc5b861ef1db26bd5c07369800654e3435cc56))
* **print:** check and export the parts as designed, wherever a joint stands ([#963](https://github.com/PartBuddy/partbuddy/issues/963)) ([8e600bf](https://github.com/PartBuddy/partbuddy/commit/8e600bfabe903d46d98bdac5836e60eb2a877d0e))
* **print:** export a joint moved just now as designed ([#984](https://github.com/PartBuddy/partbuddy/issues/984)) ([cca4614](https://github.com/PartBuddy/partbuddy/commit/cca461423023b518ed5509d63ae12c514bfdc56f))
* **print:** find an extrusion's end and a shell's wall again as print face ([#1030](https://github.com/PartBuddy/partbuddy/issues/1030)) ([ba4f9a5](https://github.com/PartBuddy/partbuddy/commit/ba4f9a59d75c7cf67662a923731cef9dd48375ee))
* **print:** take no open cable channel for a screw hole ([#966](https://github.com/PartBuddy/partbuddy/issues/966)) ([ac3bc2a](https://github.com/PartBuddy/partbuddy/commit/ac3bc2a4d7f0e27b38933c6d59377a7f7e552cc0))
* **project:** a bought screw does not name the project of a new part ([#968](https://github.com/PartBuddy/partbuddy/issues/968)) ([4b52e4a](https://github.com/PartBuddy/partbuddy/commit/4b52e4a123110f1254592234bc699c7e45d04c93))
* **project:** take in every file dropped at once, not only the first ([#971](https://github.com/PartBuddy/partbuddy/issues/971)) ([7639ab0](https://github.com/PartBuddy/partbuddy/commit/7639ab0e381ef545d42548f850ec4e40be1060d5))
* **scan:** close the guided panel once the scan goes to the chat ([#1033](https://github.com/PartBuddy/partbuddy/issues/1033)) ([c10e94e](https://github.com/PartBuddy/partbuddy/commit/c10e94eb915c98cec19848d9600e04dc5536d31a))
* **scan:** do not take a part's flat underside for the table, and find small tables ([#978](https://github.com/PartBuddy/partbuddy/issues/978)) ([4ce8684](https://github.com/PartBuddy/partbuddy/commit/4ce868446532c9b85f26bc107e2670f4814889e5))
* **scan:** end what runs on a scan with its project, its panel or its tool ([#1002](https://github.com/PartBuddy/partbuddy/issues/1002)) ([94a4980](https://github.com/PartBuddy/partbuddy/commit/94a4980be24fccf759761ea04eb8f57550d2ca5f))
* **scan:** find a turntable whose rim was scanned too, and clear it away in one step ([#973](https://github.com/PartBuddy/partbuddy/issues/973)) ([4e2b1f2](https://github.com/PartBuddy/partbuddy/commit/4e2b1f2dc007fede1777e5232ca16a959300ef7b))
* **scan:** find where a scan belongs after its holder was turned and reshaped ([#1038](https://github.com/PartBuddy/partbuddy/issues/1038)) ([28c193c](https://github.com/PartBuddy/partbuddy/commit/28c193cc8a767b678a7d2f0fb7e1b89ed03aa6e6))
* **scan:** keep a part that stands straight already from being set on a small flat edge ([#982](https://github.com/PartBuddy/partbuddy/issues/982)) ([011543a](https://github.com/PartBuddy/partbuddy/commit/011543a2fa54d89143521b6b9f939a44d013740a))
* **scan:** keep a red piece with a click, and show notices above the marking bar ([#987](https://github.com/PartBuddy/partbuddy/issues/987)) ([4db74d9](https://github.com/PartBuddy/partbuddy/commit/4db74d9b9ba54d4d66479d2a6a96c3e29d3325ed))
* **scan:** keep a scan truer when it is made smaller ([#993](https://github.com/PartBuddy/partbuddy/issues/993)) ([bf4206c](https://github.com/PartBuddy/partbuddy/commit/bf4206c7db5b85b7b2554cdb096f9f7e80643f6a))
* **scan:** keep a scan with its turned body when the pocket is taken back ([#1025](https://github.com/PartBuddy/partbuddy/issues/1025)) ([a101d64](https://github.com/PartBuddy/partbuddy/commit/a101d642d7f8eae78dd2572d07d1a6a853d6d926))
* **scan:** keep the guided panel at the right step, merged scans hidden, and small windows usable ([#997](https://github.com/PartBuddy/partbuddy/issues/997)) ([b6edcb4](https://github.com/PartBuddy/partbuddy/commit/b6edcb49d0688ef9116c116b2b3a2ee842ece9c4))
* **scan:** keep the hull small enough to cut with on a rough scan ([#1007](https://github.com/PartBuddy/partbuddy/issues/1007)) ([8c65d93](https://github.com/PartBuddy/partbuddy/commit/8c65d93260884685094f95da9e060db5f3335072))
* **scan:** keep the merged scan's name until it is one side again ([#1024](https://github.com/PartBuddy/partbuddy/issues/1024)) ([41a837b](https://github.com/PartBuddy/partbuddy/commit/41a837ba6b22dae1dca8f4ed9b543e63cefa0be3))
* **scan:** keep the room of a pocket cut for a rough scan ([#929](https://github.com/PartBuddy/partbuddy/issues/929)) ([a0298ff](https://github.com/PartBuddy/partbuddy/commit/a0298ff571a8168be295b9cbd4ccd759773452de))
* **scan:** keep the window moving when much of a scan is marked ([#1000](https://github.com/PartBuddy/partbuddy/issues/1000)) ([7635002](https://github.com/PartBuddy/partbuddy/commit/763500226877e4057fbaea5661f05cafbc7111e0))
* **scan:** let a filled hole go on as the surface round it does ([#992](https://github.com/PartBuddy/partbuddy/issues/992)) ([df55b7b](https://github.com/PartBuddy/partbuddy/commit/df55b7b1abc469ae4bff3aeb9b18fb0a29da8afe))
* **scan:** measure how far a scan leans, not how its walls are drafted ([#937](https://github.com/PartBuddy/partbuddy/issues/937)) ([ffd59b2](https://github.com/PartBuddy/partbuddy/commit/ffd59b21e7875e52499aa5a5f296fbe41036c2e6))
* **scan:** name a merged scan as the whole, count filled holes alike ([#1021](https://github.com/PartBuddy/partbuddy/issues/1021)) ([c54e2e4](https://github.com/PartBuddy/partbuddy/commit/c54e2e4ae0b31d61ca026b1edb88690a0ed296c3))
* **scan:** name all tools once in the scan panel, as the way back from a tool ([#1016](https://github.com/PartBuddy/partbuddy/issues/1016)) ([47cd48f](https://github.com/PartBuddy/partbuddy/commit/47cd48f067c90b4d38f2aaa14b68b61497e4ffdb))
* **scan:** name the next step, put the answer where it is seen, and wait for no caliper ([#975](https://github.com/PartBuddy/partbuddy/issues/975)) ([504305b](https://github.com/PartBuddy/partbuddy/commit/504305b183eb627b5620c21fd5e57418e84eba06))
* **scan:** offer standing a scan up when its project is opened before that was done ([#1010](https://github.com/PartBuddy/partbuddy/issues/1010)) ([f944e93](https://github.com/PartBuddy/partbuddy/commit/f944e937672298f385e571b13221d9e544c4ec58))
* **scan:** say before the cut when a hull is too large for SolidCraft ([#1009](https://github.com/PartBuddy/partbuddy/issues/1009)) ([c215d60](https://github.com/PartBuddy/partbuddy/commit/c215d60b68279ee60611003f41d300c7080e163c))
* **scan:** say when a file is damaged or incomplete ([#1008](https://github.com/PartBuddy/partbuddy/issues/1008)) ([bca3236](https://github.com/PartBuddy/partbuddy/commit/bca3236e292dca737afa4c7f25428100d82d01a3))
* **scan:** smooth a noisy scan too, not only a calm one ([#994](https://github.com/PartBuddy/partbuddy/issues/994)) ([5e58c40](https://github.com/PartBuddy/partbuddy/commit/5e58c4062bffb9b578a5eaa639473e75b485fa78))
* **scan:** take a scan along when its fitted body is turned or moved ([#1018](https://github.com/PartBuddy/partbuddy/issues/1018)) ([b56e695](https://github.com/PartBuddy/partbuddy/commit/b56e695b4a26a52b08b5b8c7f7ad1a26c379ce41))
* **scan:** take back every place smoothed, not only the last five ([#955](https://github.com/PartBuddy/partbuddy/issues/955)) ([bc1ed71](https://github.com/PartBuddy/partbuddy/commit/bc1ed71627476e837b0e57c7d490f634158d7815))
* **scan:** write an edit to the end when the app is closed right after it ([#1011](https://github.com/PartBuddy/partbuddy/issues/1011)) ([44d808a](https://github.com/PartBuddy/partbuddy/commit/44d808aebf35ab5f30754622e9aeba1e958e3b76))
* **templates:** the wall holder opens without a yellow hint ([#959](https://github.com/PartBuddy/partbuddy/issues/959)) ([7b206e1](https://github.com/PartBuddy/partbuddy/commit/7b206e1480022f23749f3d7f21af3fa037a37f13))
* **ui:** keep shortcuts and pasted fractions right in number fields ([#1013](https://github.com/PartBuddy/partbuddy/issues/1013)) ([5cb0321](https://github.com/PartBuddy/partbuddy/commit/5cb0321a33e73fb489620e9a27ec9f8ff56f5658))
* **ui:** no 'Done.' before a step is deleted ([#986](https://github.com/PartBuddy/partbuddy/issues/986)) ([f46a83b](https://github.com/PartBuddy/partbuddy/commit/f46a83b423d3e307d6775e67e81ec74a8da172b8))
* **ui:** read a pasted decimal sign right in an empty or marked number field ([#1014](https://github.com/PartBuddy/partbuddy/issues/1014)) ([86c94bf](https://github.com/PartBuddy/partbuddy/commit/86c94bf28d6e03daa09415ad59960f0cb7059956))
* **ui:** say what runs only once a file or place is chosen ([#989](https://github.com/PartBuddy/partbuddy/issues/989)) ([79ff96b](https://github.com/PartBuddy/partbuddy/commit/79ff96b2af75232c0e3043235dec1e419b916de9))
* **ui:** say why a design cannot be inserted and that no readings change nothing ([#928](https://github.com/PartBuddy/partbuddy/issues/928)) ([93432be](https://github.com/PartBuddy/partbuddy/commit/93432bed5191e43324aecdb9555b3bc6743a2ff6))
* **ui:** take a decimal point or comma as what it is in every number field ([#1006](https://github.com/PartBuddy/partbuddy/issues/1006)) ([37cc3e5](https://github.com/PartBuddy/partbuddy/commit/37cc3e5abacb7979b0455a761b70e6265ee119d1))
* **ui:** take a faded tooltip out of the page ([#991](https://github.com/PartBuddy/partbuddy/issues/991)) ([e514b26](https://github.com/PartBuddy/partbuddy/commit/e514b26399ed282b26d3055ff2fbf78b0f221ca7))
* **viewer:** a bore's ring keeps an even width at its rim ([#936](https://github.com/PartBuddy/partbuddy/issues/936)) ([5898d84](https://github.com/PartBuddy/partbuddy/commit/5898d84588003affbe2620b921768f69dc49b850))
* **viewer:** a pulled part leaves the camera alone, and its test waits for it ([#956](https://github.com/PartBuddy/partbuddy/issues/956)) ([1c02468](https://github.com/PartBuddy/partbuddy/commit/1c02468629c72b1dc6bd03221c21802cb30768d6))
* **viewer:** exploded view shows every part of a large assembly ([#950](https://github.com/PartBuddy/partbuddy/issues/950)) ([1fee7e9](https://github.com/PartBuddy/partbuddy/commit/1fee7e991728010c7c919c1c4ed715fae65ea75c))
* **viewer:** fit the view beside the open scan panel ([#939](https://github.com/PartBuddy/partbuddy/issues/939)) ([c243ac0](https://github.com/PartBuddy/partbuddy/commit/c243ac053b6df784526e09867ca7705c49d2b0f3))
* **viewer:** keep the view tools apart, no print verdict without a body ([#977](https://github.com/PartBuddy/partbuddy/issues/977)) ([12f3c18](https://github.com/PartBuddy/partbuddy/commit/12f3c1896a23fb7c06d683c7ec320ef274034ebf))
* **viewer:** no crumbs beside a picked bore's ring ([#931](https://github.com/PartBuddy/partbuddy/issues/931)) ([e03a8f9](https://github.com/PartBuddy/partbuddy/commit/e03a8f9a29f18007295baf56a42d0df7928e2fcf))
* **viewer:** no dark hairline inside a selected bore's ring ([#942](https://github.com/PartBuddy/partbuddy/issues/942)) ([203f272](https://github.com/PartBuddy/partbuddy/commit/203f272320216710509f30bb295b40a28c942b24))
* **viewer:** readable assembly steps and a tighter exploded view ([#930](https://github.com/PartBuddy/partbuddy/issues/930)) ([33ef331](https://github.com/PartBuddy/partbuddy/commit/33ef331d11a2830a11dfb7171457dc7bc7d031fc))
* **viewer:** rounder bores on parts over 50 mm ([#941](https://github.com/PartBuddy/partbuddy/issues/941)) ([6a4cf36](https://github.com/PartBuddy/partbuddy/commit/6a4cf36cf0dd7893dd76e70a2db3e03ef8670758))


### Performance

* **mirror:** mesh only the bodies that changed ([#952](https://github.com/PartBuddy/partbuddy/issues/952)) ([28f0d42](https://github.com/PartBuddy/partbuddy/commit/28f0d42a25515102e903c5b2cce3da6a2be6f92f))
* **scan:** look for what broke off a scan twice as fast ([#1004](https://github.com/PartBuddy/partbuddy/issues/1004)) ([9a17b84](https://github.com/PartBuddy/partbuddy/commit/9a17b846d40fdf6afcebd754ec10700db1486cd5))
* **scan:** read clouds of millions of points in half the time, with a quarter of the triangles ([#972](https://github.com/PartBuddy/partbuddy/issues/972)) ([e3ce911](https://github.com/PartBuddy/partbuddy/commit/e3ce911afb4fc1bdf1a85a90c7c66e7779d79c92))
* **scan:** work out the hull for a pocket up to four times faster ([#999](https://github.com/PartBuddy/partbuddy/issues/999)) ([e6fee2f](https://github.com/PartBuddy/partbuddy/commit/e6fee2f94ff8136d8c3771b65f36a23e1bfb97bf))

## [0.3.19](https://github.com/PartBuddy/partbuddy/compare/v0.3.18...v0.3.19) (2026-12-30)


### Features

* **actions:** repeat a pocket, hole or boss by a click on it ([#879](https://github.com/PartBuddy/partbuddy/issues/879)) ([dff6660](https://github.com/PartBuddy/partbuddy/commit/dff66609b393c01cb51a5e67a119ece500acada1))
* **actions:** split a body along another one ([#881](https://github.com/PartBuddy/partbuddy/issues/881)) ([18ce3ba](https://github.com/PartBuddy/partbuddy/commit/18ce3ba8a4871fa3612c87e1385019259d3396c4))
* **agent:** ask where a part is used, warn from it and say it in the sharing package ([#823](https://github.com/PartBuddy/partbuddy/issues/823)) ([42542eb](https://github.com/PartBuddy/partbuddy/commit/42542ebbb379bc7b0c7b641396076fe851788f77))
* **assistant:** ask for sizes on a measuring sheet with empty fields ([#873](https://github.com/PartBuddy/partbuddy/issues/873)) ([f889a42](https://github.com/PartBuddy/partbuddy/commit/f889a424bb83f835de8daad81bb21c29a01b4c6e))
* **assistant:** build on parts the design places more than once ([#889](https://github.com/PartBuddy/partbuddy/issues/889)) ([ba65495](https://github.com/PartBuddy/partbuddy/commit/ba654951ef937cac0a4dc2a1182d671cfc81d909))
* **assistant:** check that the design survives the ranges of its sizes ([#883](https://github.com/PartBuddy/partbuddy/issues/883)) ([b5b95b8](https://github.com/PartBuddy/partbuddy/commit/b5b95b8d9e25488ef67f932efe36412a2e2c572d))
* **assistant:** let the assistant read a 3D scan and cut a pocket for it ([#878](https://github.com/PartBuddy/partbuddy/issues/878)) ([ec6e358](https://github.com/PartBuddy/partbuddy/commit/ec6e35878f32055234e66d276274f144910858c4))
* **assistant:** let the assistant rebuild a scanned part and check it ([#885](https://github.com/PartBuddy/partbuddy/issues/885)) ([117295b](https://github.com/PartBuddy/partbuddy/commit/117295b9af449565539d9d2ff221d055285cc103))
* **assistant:** put back what broke off a scan only when asked ([#893](https://github.com/PartBuddy/partbuddy/issues/893)) ([8213eed](https://github.com/PartBuddy/partbuddy/commit/8213eed0f1d375d8c772aae0622c0127d07f1dbc))
* **assistant:** show the assistant what a scan looks like ([#895](https://github.com/PartBuddy/partbuddy/issues/895)) ([22393a2](https://github.com/PartBuddy/partbuddy/commit/22393a298d0458725ff99a4da1b02ac101dfa5d8))
* **blocks:** adjust an SVG drawing in a small editor before it is placed ([#859](https://github.com/PartBuddy/partbuddy/issues/859)) ([e56cc92](https://github.com/PartBuddy/partbuddy/commit/e56cc92191c0aa6a53b9771cd933aa3dd2612640))
* **blocks:** put an SVG in flush in another colour for a multi-colour print ([#856](https://github.com/PartBuddy/partbuddy/issues/856)) ([daac75e](https://github.com/PartBuddy/partbuddy/commit/daac75e9aa50c6143b254e076853f61f6e144317))
* **check:** warn where the load of a built feature crosses the layers ([#828](https://github.com/PartBuddy/partbuddy/issues/828)) ([d3e3cbd](https://github.com/PartBuddy/partbuddy/commit/d3e3cbdbc93a894287627e6cb768e7d5b2b06dff))
* **import:** close an open mesh before converting it to faces ([#868](https://github.com/PartBuddy/partbuddy/issues/868)) ([7eefa99](https://github.com/PartBuddy/partbuddy/commit/7eefa99c6617884d930008415313d70ee8af2f44))
* **import:** open packed STEP files and pass on SolidCraft's warnings ([#880](https://github.com/PartBuddy/partbuddy/issues/880)) ([9313b27](https://github.com/PartBuddy/partbuddy/commit/9313b2784173f13ee0ba110aef20d83ea9a40cd6))
* **intent:** write down what each built feature is for ([#822](https://github.com/PartBuddy/partbuddy/issues/822)) ([742c191](https://github.com/PartBuddy/partbuddy/commit/742c19172174a9e6f052fc8ad0a19114ba880580))
* **linux:** run PartBuddy on Linux from an experimental AppImage, contributed by csidirop ([fa2029d](https://github.com/PartBuddy/partbuddy/commit/fa2029d9689d0867816a7978350032353f1f826d))
* **parts:** offer wood screws, tee nuts, thin and flange nuts and pan head screws ([#861](https://github.com/PartBuddy/partbuddy/issues/861)) ([3ee88a9](https://github.com/PartBuddy/partbuddy/commit/3ee88a971e3e6d62f025d79246e97d43b058bd9a))
* **print:** data sheet density and heat deflection per material, warned about by the assistant ([#821](https://github.com/PartBuddy/partbuddy/issues/821)) ([b64cb42](https://github.com/PartBuddy/partbuddy/commit/b64cb42c1fe1f20e8bffe3a9d45a23a587e6b685))
* **printers:** add the Bambu Lab P1P to the printer catalog ([#849](https://github.com/PartBuddy/partbuddy/issues/849)) ([bc0feb8](https://github.com/PartBuddy/partbuddy/commit/bc0feb802944ade2568f85bb62fd6c82750219f2))
* **print:** list the parts to put in, with the layer to pause before ([#830](https://github.com/PartBuddy/partbuddy/issues/830)) ([5310251](https://github.com/PartBuddy/partbuddy/commit/5310251fa7efe8c7c755cb80edc476cad347e118))
* **print:** print a fit test of only the picked places ([#877](https://github.com/PartBuddy/partbuddy/issues/877)) ([599bb4d](https://github.com/PartBuddy/partbuddy/commit/599bb4d18050a323a5d63643bc7e1124c31d5a58))
* **print:** say the printed mass as an estimated span ([#835](https://github.com/PartBuddy/partbuddy/issues/835)) ([094155c](https://github.com/PartBuddy/partbuddy/commit/094155cdf029b5c7403dc97aea998fdc8bd7a406))
* **scan:** clean a scan and stand it on a face ([#863](https://github.com/PartBuddy/partbuddy/issues/863)) ([04448d4](https://github.com/PartBuddy/partbuddy/commit/04448d4d738f9b9277b6372a8091a14906a803da))
* **scan:** cut a pocket for a scanned thing and measure its room ([#871](https://github.com/PartBuddy/partbuddy/issues/871)) ([99c0de0](https://github.com/PartBuddy/partbuddy/commit/99c0de0057893a3fe0bca3278c36392c0e5213ce))
* **scan:** load 3D scans beside the design, show and measure them ([#858](https://github.com/PartBuddy/partbuddy/issues/858)) ([5f9c069](https://github.com/PartBuddy/partbuddy/commit/5f9c0695bbeae5a3b3e0c7213245db3c50b0f969))
* **scan:** measure clicked faces and check the scale against a caliper ([#865](https://github.com/PartBuddy/partbuddy/issues/865)) ([c229136](https://github.com/PartBuddy/partbuddy/commit/c22913662ae8c43a1ebe9915c507ee05a297ad5a))
* **scan:** put back what broke off a scanned part ([#890](https://github.com/PartBuddy/partbuddy/issues/890)) ([3cc1654](https://github.com/PartBuddy/partbuddy/commit/3cc165480161faf98194eac33574c0617940c1ab))
* **scan:** show how far a scan lies from the rebuilt part ([#884](https://github.com/PartBuddy/partbuddy/issues/884)) ([f147b56](https://github.com/PartBuddy/partbuddy/commit/f147b56b7a3cfc88ab2d8fe4797144d1128becff))
* **scan:** turn a cut through a scan into a sketch or a body ([#882](https://github.com/PartBuddy/partbuddy/issues/882)) ([fd21aaa](https://github.com/PartBuddy/partbuddy/commit/fd21aaa7ff73ce27739b0a681c896649c18f1937))
* **scan:** work out what broke off a scanned part ([#888](https://github.com/PartBuddy/partbuddy/issues/888)) ([210cfb3](https://github.com/PartBuddy/partbuddy/commit/210cfb346579952691c3ddc91f7e83d789361a52))
* **share:** add a parts list to the sharing package ([#833](https://github.com/PartBuddy/partbuddy/issues/833)) ([dd04ded](https://github.com/PartBuddy/partbuddy/commit/dd04ded47432ce0f39ba3bace3ad3314a2b60b7d))
* **share:** add the text for a model page to the sharing package ([#848](https://github.com/PartBuddy/partbuddy/issues/848)) ([9a49e21](https://github.com/PartBuddy/partbuddy/commit/9a49e216ce9fb5182e51de6a8dd13c292285d084))
* **site:** german website facts and what's new, checked against the english ones ([#817](https://github.com/PartBuddy/partbuddy/issues/817)) ([0127020](https://github.com/PartBuddy/partbuddy/commit/01270204f98512ca09006e4713fa96cc78dbf343))
* **slicer:** give each body of another filament its own slot ([#827](https://github.com/PartBuddy/partbuddy/issues/827)) ([a8044b8](https://github.com/PartBuddy/partbuddy/commit/a8044b83038f196d8e2c9de02c099833070f3b79))
* **slicer:** keep the slicer's saved project and replace only the meshes ([#829](https://github.com/PartBuddy/partbuddy/issues/829)) ([108937c](https://github.com/PartBuddy/partbuddy/commit/108937c6ea7cb09223c4d4f1e080705a40bc0188))
* **slicer:** open in Bambu Studio and OrcaSlicer from one file in the project ([#824](https://github.com/PartBuddy/partbuddy/issues/824)) ([3ee71ea](https://github.com/PartBuddy/partbuddy/commit/3ee71eabcf4a4d5efa5a4dfe7241aef3512265d8))
* **solidcraft:** check SolidCraft 0.77.0 and recommend it ([#874](https://github.com/PartBuddy/partbuddy/issues/874)) ([80a81e3](https://github.com/PartBuddy/partbuddy/commit/80a81e3b02e94b7eeb7384f52b7bda8be2a165eb))
* **tree:** show SolidCraft's default sketch names in the interface's words ([#847](https://github.com/PartBuddy/partbuddy/issues/847)) ([dc3665a](https://github.com/PartBuddy/partbuddy/commit/dc3665a6caad7d79d6ddab3b8d86ceb27c424b7a))
* **viewer:** put the view cube and its tools in one card ([#857](https://github.com/PartBuddy/partbuddy/issues/857)) ([527dfb2](https://github.com/PartBuddy/partbuddy/commit/527dfb23b7bf18ff43211d45477eed6d4227784b))


### Bug Fixes

* **assembly:** keep the step that plays in sight in the step list ([#854](https://github.com/PartBuddy/partbuddy/issues/854)) ([71b8038](https://github.com/PartBuddy/partbuddy/commit/71b803808f4cd8b3d6375296be0d26b7b4057e47))
* **assistant:** ask only for the sizes a fit depends on when rebuilding a scan ([#906](https://github.com/PartBuddy/partbuddy/issues/906)) ([7be7073](https://github.com/PartBuddy/partbuddy/commit/7be70736f64bbb6000ce2a2a121d69c72743157c))
* **assistant:** let the assistant list only the faces that point one way ([#905](https://github.com/PartBuddy/partbuddy/issues/905)) ([acb86d9](https://github.com/PartBuddy/partbuddy/commit/acb86d921a9bcf2704cad95fb8d2759c9082e6aa))
* **assistant:** move logos and group hinges on the right copy of a part ([#894](https://github.com/PartBuddy/partbuddy/issues/894)) ([e360ddb](https://github.com/PartBuddy/partbuddy/commit/e360ddb79aaa4bc15eebd2aae17c2e272bfed5e8))
* **assistant:** say that a measuring sheet needs at least one size ([#912](https://github.com/PartBuddy/partbuddy/issues/912)) ([845ed7a](https://github.com/PartBuddy/partbuddy/commit/845ed7a3ca3b6a435773600ef405f40c1cb0cd10))
* **assistant:** say that Claude Code needs its own install beside the desktop app ([#850](https://github.com/PartBuddy/partbuddy/issues/850)) ([3c71eb4](https://github.com/PartBuddy/partbuddy/commit/3c71eb4a66bb339e2432fc257a4204e3481f6a14))
* **assistant:** say when Claude does not accept the account's plan ([#899](https://github.com/PartBuddy/partbuddy/issues/899)) ([c624349](https://github.com/PartBuddy/partbuddy/commit/c6243491b7aa3c340368a27507ab009d4416ac68))
* **blocks:** build on the picked copy of a part placed more than once ([#876](https://github.com/PartBuddy/partbuddy/issues/876)) ([2096239](https://github.com/PartBuddy/partbuddy/commit/2096239c637dad098ef09b261843cc271e524bbf))
* **blocks:** keep a chosen SVG on the face that was picked ([#872](https://github.com/PartBuddy/partbuddy/issues/872)) ([c35fb8c](https://github.com/PartBuddy/partbuddy/commit/c35fb8c2bc2ea42d20338bdeb7f77559d43424f0))
* **blocks:** keep an SVG drawing on the picked face of a loaded part ([#875](https://github.com/PartBuddy/partbuddy/issues/875)) ([55b6ef8](https://github.com/PartBuddy/partbuddy/commit/55b6ef8acb93d4b1b8562867e0d73727db0abb2e))
* **check:** say which features the load check had to skip ([#860](https://github.com/PartBuddy/partbuddy/issues/860)) ([9a32e84](https://github.com/PartBuddy/partbuddy/commit/9a32e844d95112efb843cc8a73a7982a0ab5b4b2))
* **check:** show the user which features the load check had to skip ([#870](https://github.com/PartBuddy/partbuddy/issues/870)) ([a2da3cf](https://github.com/PartBuddy/partbuddy/commit/a2da3cfbb5f25bef99450e6784d60f2d13353aba))
* **check:** take no hinge bore for a screw hole a driver cannot reach ([#819](https://github.com/PartBuddy/partbuddy/issues/819)) ([5ad6fe0](https://github.com/PartBuddy/partbuddy/commit/5ad6fe04e8ec0837a177d2129a7b0b5a98aecf16))
* **check:** tell no plug peg as a load across the layers ([#832](https://github.com/PartBuddy/partbuddy/issues/832)) ([e653246](https://github.com/PartBuddy/partbuddy/commit/e653246bc79434bbc927cc2507effbdd29cd5696))
* **deps:** update ai sdk ([#838](https://github.com/PartBuddy/partbuddy/issues/838)) ([a05669a](https://github.com/PartBuddy/partbuddy/commit/a05669a6774d948b1be4729f4b47eba5762f17aa))
* **deps:** update dependency @fontsource-variable/inter to v5.3.2 ([#841](https://github.com/PartBuddy/partbuddy/issues/841)) ([f7d9597](https://github.com/PartBuddy/partbuddy/commit/f7d95978928e9890ce6388646a6411d2a9064283))
* **deps:** update dependency @napi-rs/keyring to v2.1.3 ([#842](https://github.com/PartBuddy/partbuddy/issues/842)) ([6478957](https://github.com/PartBuddy/partbuddy/commit/6478957963372788f283fb79c414c307d85e5a35))
* **deps:** update dependency fflate to v0.8.4 ([#843](https://github.com/PartBuddy/partbuddy/issues/843)) ([4fb671b](https://github.com/PartBuddy/partbuddy/commit/4fb671b285134847d548f5b72d9601d0d473fdcf))
* **deps:** update dependency n8ao to v2.1.2 ([#844](https://github.com/PartBuddy/partbuddy/issues/844)) ([5071329](https://github.com/PartBuddy/partbuddy/commit/5071329b4b79071560faa24a8e649b0aaa0b0ee9))
* **intent:** never let intent.json stop the save or lose what it holds ([#855](https://github.com/PartBuddy/partbuddy/issues/855)) ([6a86e35](https://github.com/PartBuddy/partbuddy/commit/6a86e35d5800c34cc4badaf350826f22d0700dd7))
* **measure:** place the labels of measures alike as one card ([#826](https://github.com/PartBuddy/partbuddy/issues/826)) ([02e8ac9](https://github.com/PartBuddy/partbuddy/commit/02e8ac9940ebd31a43a8ac093ad956a587f5a23b))
* **measure:** set a lone angle's value on its arc, without a leader ([#825](https://github.com/PartBuddy/partbuddy/issues/825)) ([4618977](https://github.com/PartBuddy/partbuddy/commit/4618977cd4a4f8d5de4ea2748d49f5a47fa61fc8))
* **names:** pick free sketch names whatever their letter case ([#864](https://github.com/PartBuddy/partbuddy/issues/864)) ([1614bed](https://github.com/PartBuddy/partbuddy/commit/1614bed9f93644e4d9f9f7a534a6222085bd03f6))
* **print:** keep a print face set while the print check measures ([#902](https://github.com/PartBuddy/partbuddy/issues/902)) ([856bcf4](https://github.com/PartBuddy/partbuddy/commit/856bcf4b90d67c52c9c2610fe04a8c5c12c2b4ca))
* **print:** keep the tolerance assistant's buttons at the foot and its steps uncovered ([#852](https://github.com/PartBuddy/partbuddy/issues/852)) ([497ab05](https://github.com/PartBuddy/partbuddy/commit/497ab05dd0e7ff57b531280eb93c8b830f834ec0))
* **print:** lay a part placed more than once on the bed again ([#862](https://github.com/PartBuddy/partbuddy/issues/862)) ([313503c](https://github.com/PartBuddy/partbuddy/commit/313503c71173a92e8e00c09c8c9b666ea5104e50))
* **print:** stop the joint check after seconds when parts already overlap ([#904](https://github.com/PartBuddy/partbuddy/issues/904)) ([58cee78](https://github.com/PartBuddy/partbuddy/commit/58cee781f72c8adb01dc3545e7765360549f06ff))
* **projects:** keep what SolidCraft saved also on the first save after a rename ([#892](https://github.com/PartBuddy/partbuddy/issues/892)) ([cc64865](https://github.com/PartBuddy/partbuddy/commit/cc64865f4ad1e7ccacd304e8d94204b2a3ecfa7e))
* **projects:** let large project packages be imported again ([#891](https://github.com/PartBuddy/partbuddy/issues/891)) ([b633c59](https://github.com/PartBuddy/partbuddy/commit/b633c59d500ebbe72caae952a60592b57809fec8))
* **projects:** save versions and packages of the state on screen ([#897](https://github.com/PartBuddy/partbuddy/issues/897)) ([ef9ede4](https://github.com/PartBuddy/partbuddy/commit/ef9ede4eee63e88797485ef02e20789ae0e3edd2))
* **projects:** say when a design is open in SolidCraft too and keep what was saved there ([#887](https://github.com/PartBuddy/partbuddy/issues/887)) ([fac1d7c](https://github.com/PartBuddy/partbuddy/commit/fac1d7c7c4dcd2800eae40e0eeaffd4008e6712a))
* **repair:** keep a flat hole flat when closing an open part ([#869](https://github.com/PartBuddy/partbuddy/issues/869)) ([5b4f79b](https://github.com/PartBuddy/partbuddy/commit/5b4f79bdf93e07a67b18d8bc0871b44109cb91be))
* **scan:** keep the hull of a scan from running through itself ([#909](https://github.com/PartBuddy/partbuddy/issues/909)) ([983b72c](https://github.com/PartBuddy/partbuddy/commit/983b72c621160f0d5a2cefe3a6ec88247049173a))
* **scan:** leave no splinters on the piece put back on a noisy scan ([#911](https://github.com/PartBuddy/partbuddy/issues/911)) ([0172fd4](https://github.com/PartBuddy/partbuddy/commit/0172fd46664525e26462a1b96be2c1b3a9477981))
* **scan:** tell the assistant about holes and unscanned sides ([#886](https://github.com/PartBuddy/partbuddy/issues/886)) ([40755eb](https://github.com/PartBuddy/partbuddy/commit/40755ebcc8702f04dd33c6aecc366c174ab643ef))
* **shell:** end a title bar control's hover when the pointer moves on to the drag region ([#818](https://github.com/PartBuddy/partbuddy/issues/818)) ([6e19feb](https://github.com/PartBuddy/partbuddy/commit/6e19feb7822451ebfe71866c13fabd5fff470096))
* **shell:** load the interface again after its process ended ([#896](https://github.com/PartBuddy/partbuddy/issues/896)) ([a4828d7](https://github.com/PartBuddy/partbuddy/commit/a4828d78d63a0dcefb330e32fedafc2105c623e6))
* **solidcraft:** end all of a cancelled SolidCraft run ([#866](https://github.com/PartBuddy/partbuddy/issues/866)) ([870bfe4](https://github.com/PartBuddy/partbuddy/commit/870bfe47df9a3cc367914c364f23fe7add7aff2d))
* **ui:** settings in the middle of the window, no update notice left once the download runs ([#814](https://github.com/PartBuddy/partbuddy/issues/814)) ([a940b2c](https://github.com/PartBuddy/partbuddy/commit/a940b2c1d64bddd0681e133646c21ec94629732d))
* **versions:** compare every copy of a part with the same copy in the version ([#903](https://github.com/PartBuddy/partbuddy/issues/903)) ([aa7171c](https://github.com/PartBuddy/partbuddy/commit/aa7171c5a27b4e59106ce432101231b948ae75b2))
* **versions:** keep the line of a changed body inside the dialog ([#907](https://github.com/PartBuddy/partbuddy/issues/907)) ([3261b28](https://github.com/PartBuddy/partbuddy/commit/3261b28297040ac88a32d0ae2b5cb3b65baaea7b))
* **viewer:** keep the selection bar off a bore's countersink ([#836](https://github.com/PartBuddy/partbuddy/issues/836)) ([c86b0f8](https://github.com/PartBuddy/partbuddy/commit/c86b0f876a1ba12d5c4ca35748be441c41d4837f))
* **viewer:** keep what is picked when a new part gets its name ([#900](https://github.com/PartBuddy/partbuddy/issues/900)) ([3432bd0](https://github.com/PartBuddy/partbuddy/commit/3432bd0acbe4a3954eae645e78b3a0af7761c8af))
* **viewer:** open a dock form on the first click after another one was open ([#908](https://github.com/PartBuddy/partbuddy/issues/908)) ([5e25f3a](https://github.com/PartBuddy/partbuddy/commit/5e25f3af3f87afb9670fdf90e7d061daab1b09e9))
* **viewer:** open the logo controls on every copy of a part ([#901](https://github.com/PartBuddy/partbuddy/issues/901)) ([57e9f7f](https://github.com/PartBuddy/partbuddy/commit/57e9f7fe4272408bb23ee7ebcb7aad7d83f5a30d))
* **view:** take only the bodies a crossing frame actually touches ([#831](https://github.com/PartBuddy/partbuddy/issues/831)) ([a0026d0](https://github.com/PartBuddy/partbuddy/commit/a0026d0787a72fc6546cb30beb113e528c14658a))

## [0.3.18](https://github.com/PartBuddy/partbuddy/compare/v0.3.17...v0.3.18) (2026-12-12)


### Features

* **actions:** combine two bodies and lay a body on the bed ([#627](https://github.com/PartBuddy/partbuddy/issues/627)) ([1ccc574](https://github.com/PartBuddy/partbuddy/commit/1ccc5740a07b282cfbd143e2f88d79545925b1ff))
* **actions:** copy a body in a row or round a hub ([#625](https://github.com/PartBuddy/partbuddy/issues/625)) ([c27c2b0](https://github.com/PartBuddy/partbuddy/commit/c27c2b0abfd62845f028b6853f6b31fb0419ded5))
* **actions:** mirror a body about a picked flat face ([#623](https://github.com/PartBuddy/partbuddy/issues/623)) ([b37a3b4](https://github.com/PartBuddy/partbuddy/commit/b37a3b45f344f539d13331b3dbef91257abe2f89))
* **actions:** pull a face by moving it before extruding it ([#633](https://github.com/PartBuddy/partbuddy/issues/633)) ([4ef883c](https://github.com/PartBuddy/partbuddy/commit/4ef883cfdd7635511b3831609b17d252ac9bc616))
* **actions:** put a body's face against another body's face ([#632](https://github.com/PartBuddy/partbuddy/issues/632)) ([9f44157](https://github.com/PartBuddy/partbuddy/commit/9f441577feba8a60974107d114a16c0cbc96ba3e))
* **assistant:** honeycomb and Voronoi openings in a wall ([#799](https://github.com/PartBuddy/partbuddy/issues/799)) ([d9f9f16](https://github.com/PartBuddy/partbuddy/commit/d9f9f1621ab367b8b5dd3477f07ce74116d473f8))
* **assistant:** let the assistant ask what each step did to the bodies ([#809](https://github.com/PartBuddy/partbuddy/issues/809)) ([7ef2213](https://github.com/PartBuddy/partbuddy/commit/7ef2213942a453a317244f4bc9832cc3db16a894))
* **assistant:** offer the next useful step above the chat's input ([#639](https://github.com/PartBuddy/partbuddy/issues/639)) ([fa8ff81](https://github.com/PartBuddy/partbuddy/commit/fa8ff811f6881901713063e9229fbf6e798b32c6))
* **assistant:** real gears and belt pulleys from SolidCraft ([#798](https://github.com/PartBuddy/partbuddy/issues/798)) ([69d759c](https://github.com/PartBuddy/partbuddy/commit/69d759c00a86747761aab82b565b45660fd9b0ca))
* **assistant:** resume the Claude Code conversation and keep key facts with the project ([#682](https://github.com/PartBuddy/partbuddy/issues/682)) ([6913237](https://github.com/PartBuddy/partbuddy/commit/69132370bbfe107f38df7e422c75e4fc6223807d))
* **assistant:** show the assistant's next step as a button above the input ([#640](https://github.com/PartBuddy/partbuddy/issues/640)) ([a6ac38d](https://github.com/PartBuddy/partbuddy/commit/a6ac38df9639f5b3af62650b8f8bf29e5ea360e8))
* **assistant:** work off open print-check findings without being asked ([#783](https://github.com/PartBuddy/partbuddy/issues/783)) ([3aeb0b9](https://github.com/PartBuddy/partbuddy/commit/3aeb0b9148d0d0a97abc6079fb1ea8cd6e596b4e))
* **check:** name a screw hole a driver cannot reach for its own part ([#803](https://github.com/PartBuddy/partbuddy/issues/803)) ([6b096be](https://github.com/PartBuddy/partbuddy/commit/6b096bed5c3fb3afe4598c70060eb71c058a9b93))
* **home:** cancel a template build and see its seconds (HO-060) ([#731](https://github.com/PartBuddy/partbuddy/issues/731)) ([27cd0af](https://github.com/PartBuddy/partbuddy/commit/27cd0afd33b7b531c0e56718995a4724fa475491))
* **import:** bring in a circuit board and offer the case round it ([#802](https://github.com/PartBuddy/partbuddy/issues/802)) ([3d97085](https://github.com/PartBuddy/partbuddy/commit/3d970852951420412949ee09613e051d3b0088eb))
* **print:** show on the part also for findings that only name bodies ([#740](https://github.com/PartBuddy/partbuddy/issues/740)) ([9b1eb2e](https://github.com/PartBuddy/partbuddy/commit/9b1eb2eaac82aa8be77824c91e51ff17c707f852))
* **solidcraft:** recommend SolidCraft 0.62.0 and know its new commands ([#801](https://github.com/PartBuddy/partbuddy/issues/801)) ([0ca8218](https://github.com/PartBuddy/partbuddy/commit/0ca82180cbae9bdc9596b44d79f5dd8ca15d7a8f))
* **structure:** mark bodies as bought-part placeholders ([#786](https://github.com/PartBuddy/partbuddy/issues/786)) ([6d36bff](https://github.com/PartBuddy/partbuddy/commit/6d36bffb89ecda9b0396b150b4ea6821d33109ca))
* **timeline:** change a step's values afterwards ([#634](https://github.com/PartBuddy/partbuddy/issues/634)) ([d2a9da7](https://github.com/PartBuddy/partbuddy/commit/d2a9da7c1987a753e0c3f945879dd835f78c46cc))
* **ui:** 2027 tokens - sand neutral, brand accent scale, Inter, radii, motion ([#645](https://github.com/PartBuddy/partbuddy/issues/645)) ([662ae06](https://github.com/PartBuddy/partbuddy/commit/662ae06a5e410c5dba2173221456a0a4c61da183))
* **ui:** assistant panel and history after the target picture (A15a) ([#662](https://github.com/PartBuddy/partbuddy/issues/662)) ([3df1402](https://github.com/PartBuddy/partbuddy/commit/3df1402a03e97efe0a85535f31d63f5709be1ce7))
* **ui:** command register, one key handler, complete shortcut overview ([#648](https://github.com/PartBuddy/partbuddy/issues/648)) ([7e1b295](https://github.com/PartBuddy/partbuddy/commit/7e1b2954b38a6fa952dba8a62f52ab3580f7d26d))
* **ui:** command search Ctrl+K and one offer model ([#654](https://github.com/PartBuddy/partbuddy/issues/654)) ([6265c98](https://github.com/PartBuddy/partbuddy/commit/6265c989e1a24a02191991defd0596946a9e94c5))
* **ui:** composer, assistant chip in the title bar and sketch pad (A15b) ([#663](https://github.com/PartBuddy/partbuddy/issues/663)) ([15ef78c](https://github.com/PartBuddy/partbuddy/commit/15ef78cb4c3263fd8561be494315ce18863b9261))
* **ui:** dialogs, toasts with undo, error texts and states ([#652](https://github.com/PartBuddy/partbuddy/issues/652)) ([c21e4bf](https://github.com/PartBuddy/partbuddy/commit/c21e4bf23187a194ae0381b2e83deb9005736ce3))
* **ui:** first start after the target picture (A13) ([#660](https://github.com/PartBuddy/partbuddy/issues/660)) ([7e78762](https://github.com/PartBuddy/partbuddy/commit/7e7876258a0fdec5109534423838e9d932abc660))
* **ui:** form fields with label, hint, error and reason ([#653](https://github.com/PartBuddy/partbuddy/issues/653)) ([a6af02f](https://github.com/PartBuddy/partbuddy/commit/a6af02f448871c41d9482905004fc43890d6f98a))
* **ui:** invalid look for segment, switch and search, minus without gap in number fields (A6/A8) ([#701](https://github.com/PartBuddy/partbuddy/issues/701)) ([e2dc35e](https://github.com/PartBuddy/partbuddy/commit/e2dc35e411f30afc43ffe7fb4c18c2063b4779cc))
* **ui:** new chat, earlier chats and the assistant's leftovers (W3) ([#694](https://github.com/PartBuddy/partbuddy/issues/694)) ([3bb1c0c](https://github.com/PartBuddy/partbuddy/commit/3bb1c0c5e491729beefbb93c4f7c957bd9910ee0))
* **ui:** notes and versions after the target picture (A18) ([#667](https://github.com/PartBuddy/partbuddy/issues/667)) ([97e3cb4](https://github.com/PartBuddy/partbuddy/commit/97e3cb41f055583b0d926d3ef08baa4d40b4719d))
* **ui:** one menu component, context menus for tiles and the tree ([#651](https://github.com/PartBuddy/partbuddy/issues/651)) ([4e6dfd5](https://github.com/PartBuddy/partbuddy/commit/4e6dfd5808f16a921aa7e8007c30ba543f3d486f))
* **ui:** print check, material, profiles, catalog, tolerance and export after the target picture (A17) ([#665](https://github.com/PartBuddy/partbuddy/issues/665)) ([1cf9e2b](https://github.com/PartBuddy/partbuddy/commit/1cf9e2b39d6e867c19fc5a3384764457c7ba26d5))
* **ui:** quiet selection, text-coloured notice actions and a calmer backdrop (A19a) ([#669](https://github.com/PartBuddy/partbuddy/issues/669)) ([9aab7c9](https://github.com/PartBuddy/partbuddy/commit/9aab7c931d964c475300e18b8f7ee092a4d87a7c))
* **ui:** rename and delete sketches and steps, H and I on tree rows (W4) ([#695](https://github.com/PartBuddy/partbuddy/issues/695)) ([ee7c348](https://github.com/PartBuddy/partbuddy/commit/ee7c348231216daefc93be59340eae98e8eb6c36))
* **ui:** settings after the target picture (A14) ([#661](https://github.com/PartBuddy/partbuddy/issues/661)) ([a04ca11](https://github.com/PartBuddy/partbuddy/commit/a04ca11f79dfa9e5a64ea4552ca5f10db8829ddc))
* **ui:** start page after the target picture (A12) ([#658](https://github.com/PartBuddy/partbuddy/issues/658)) ([90c638c](https://github.com/PartBuddy/partbuddy/commit/90c638c1c4f4edc434bb2c385b8689949aa3cdc8))
* **ui:** start page and settings remainders of A11-A14 (W2) ([#693](https://github.com/PartBuddy/partbuddy/issues/693)) ([1cdbecf](https://github.com/PartBuddy/partbuddy/commit/1cdbecf19569e38037d3b5a69f4672767ffafbe5))
* **ui:** structure tree, timeline, parameters and part details after the target picture (A16) ([#664](https://github.com/PartBuddy/partbuddy/issues/664)) ([dd68d21](https://github.com/PartBuddy/partbuddy/commit/dd68d2146bcf2b74bf1236dc8e06d12f45e5f55f))
* **ui:** texts after the glossary, de/en in step, one way to write keys (A19b) ([#668](https://github.com/PartBuddy/partbuddy/issues/668)) ([1990127](https://github.com/PartBuddy/partbuddy/commit/1990127ac80128c1793476c763e85e4acf8684e1))
* **ui:** title bar and status bar after the target picture (A11) ([#657](https://github.com/PartBuddy/partbuddy/issues/657)) ([41dc068](https://github.com/PartBuddy/partbuddy/commit/41dc068ca4e3d1a4d316b8e8af797c63e033b0e8))
* **ui:** tooltips with key caps and reasons, button states ([#649](https://github.com/PartBuddy/partbuddy/issues/649)) ([193814c](https://github.com/PartBuddy/partbuddy/commit/193814ccb938fd30c0afe50c2a636289078cda16))
* **ui:** work area layout with tabbed project panel and rails ([#655](https://github.com/PartBuddy/partbuddy/issues/655)) ([dbf83e3](https://github.com/PartBuddy/partbuddy/commit/dbf83e32fcc81e4c971e83d5791b7db8bf2c22fe))
* **viewer:** 3D mouse over WebHID (B15) ([#688](https://github.com/PartBuddy/partbuddy/issues/688)) ([1d88453](https://github.com/PartBuddy/partbuddy/commit/1d88453110a05f247858d50efc1b42c6e542f115))
* **viewer:** add a mirrored copy of a body beside a picked face ([#808](https://github.com/PartBuddy/partbuddy/issues/808)) ([3c12e7a](https://github.com/PartBuddy/partbuddy/commit/3c12e7ac0bdd6b9693513cd22cdc92e8df8ae4c3))
* **viewer:** angles and lasting measures, named views with name, picture and check (W5) ([#696](https://github.com/PartBuddy/partbuddy/issues/696)) ([81424bf](https://github.com/PartBuddy/partbuddy/commit/81424bf1835e0da044b5c399a35337956756dbd3))
* **viewer:** cut honeycomb or Voronoi openings into a picked face ([#800](https://github.com/PartBuddy/partbuddy/issues/800)) ([bcb9a78](https://github.com/PartBuddy/partbuddy/commit/bcb9a78f2c3a5dd85d920d108cf97d1b4683c00b))
* **viewer:** fine grey feature edges and a screen-space outline of the selected face (B3) ([#718](https://github.com/PartBuddy/partbuddy/issues/718)) ([106a8be](https://github.com/PartBuddy/partbuddy/commit/106a8beb8dbdeebbcf86b34a52e6b1bc6711fde5))
* **viewer:** frame selection of whole bodies, Fusion Ctrl+Shift zoom, distinct dimension icon ([#717](https://github.com/PartBuddy/partbuddy/issues/717)) ([b9b3c6a](https://github.com/PartBuddy/partbuddy/commit/b9b3c6af3521d5bbb3fbbb6196e7e7bc682ff9a3))
* **viewer:** give the paper template the frame's size to check the print by ([#806](https://github.com/PartBuddy/partbuddy/issues/806)) ([5b70912](https://github.com/PartBuddy/partbuddy/commit/5b7091216558a5ea9786b7ab674e27b22b873a38))
* **viewer:** hide and isolate bodies in the view only (B8) ([#677](https://github.com/PartBuddy/partbuddy/issues/677)) ([6a4080f](https://github.com/PartBuddy/partbuddy/commit/6a4080f67d0a4d1f5042d61e7c131527fbadce50))
* **viewer:** line look, section hatch, bed colour, finding numbers, version places (W6) ([#697](https://github.com/PartBuddy/partbuddy/issues/697)) ([0d10bfa](https://github.com/PartBuddy/partbuddy/commit/0d10bfa6637c51b24fb4026dafc457543e32e6ff))
* **viewer:** marks clear of the print check, blue plane marks, version change hint (W6b) ([#699](https://github.com/PartBuddy/partbuddy/issues/699)) ([e34b736](https://github.com/PartBuddy/partbuddy/commit/e34b7369f7ba952ea166c14208bdd409b3600dad))
* **viewer:** measure labels with leaders and stacking, measures kept in named views (W5) ([#703](https://github.com/PartBuddy/partbuddy/issues/703)) ([351d359](https://github.com/PartBuddy/partbuddy/commit/351d35968e0ee37b9e623d5290e9c59047840fd6))
* **viewer:** measure tool with snapping and measure lines in space (B11) ([#684](https://github.com/PartBuddy/partbuddy/issues/684)) ([c980533](https://github.com/PartBuddy/partbuddy/commit/c9805333ca5a1abb1c7cfe61cb921e7bb7b1e5dd))
* **viewer:** mouse navigation like other CAD programs and slicers, and touchpad gestures (B14) ([#687](https://github.com/PartBuddy/partbuddy/issues/687)) ([2bb8109](https://github.com/PartBuddy/partbuddy/commit/2bb8109409debb3a193d6b0cccf53ca42992f58c))
* **viewer:** move and turn a body with a handle ([#628](https://github.com/PartBuddy/partbuddy/issues/628)) ([3f7e4df](https://github.com/PartBuddy/partbuddy/commit/3f7e4dfb4ec2f8a1f110ad82ba346dab64defec2))
* **viewer:** move and turn a picked body by numbers typed ([#631](https://github.com/PartBuddy/partbuddy/issues/631)) ([0c2816c](https://github.com/PartBuddy/partbuddy/commit/0c2816c609baa5274931a3a8131103231ab6b991))
* **viewer:** named views per project with Alt+1 to 9 (B9) ([#678](https://github.com/PartBuddy/partbuddy/issues/678)) ([fd740fc](https://github.com/PartBuddy/partbuddy/commit/fd740fc7330d86d10e082e4c0d88b77d75172090))
* **viewer:** offer a GIF next to the video when saving the joints' playback ([#807](https://github.com/PartBuddy/partbuddy/issues/807)) ([b7b129d](https://github.com/PartBuddy/partbuddy/commit/b7b129dbaadfd2dae2759f91c3f1c4e7ab56d23d))
* **viewer:** pick the display quality from the graphics adapter ([#650](https://github.com/PartBuddy/partbuddy/issues/650)) ([ef3e168](https://github.com/PartBuddy/partbuddy/commit/ef3e1680ef8af3faaa8761fc1ffc57d1d6a8994d))
* **viewer:** print a paper template of a body at actual size ([#804](https://github.com/PartBuddy/partbuddy/issues/804)) ([980c5ac](https://github.com/PartBuddy/partbuddy/commit/980c5acea2c316b369f49fa0a71d1ff169af3b25))
* **viewer:** print an assembly sheet of the exploded parts with a parts list ([#805](https://github.com/PartBuddy/partbuddy/issues/805)) ([075fd59](https://github.com/PartBuddy/partbuddy/commit/075fd594991f0acc7f72948ce2338a2090cb7226))
* **viewer:** printability colours on the model with a legend (B12) ([#685](https://github.com/PartBuddy/partbuddy/issues/685)) ([55b3c73](https://github.com/PartBuddy/partbuddy/commit/55b3c7386902b0dae6abbbb9984a00f965eae208))
* **viewer:** screenshot in 1×/2×/4× and a presentation view with a turntable (B13) ([#686](https://github.com/PartBuddy/partbuddy/issues/686)) ([f09fa3c](https://github.com/PartBuddy/partbuddy/commit/f09fa3c37faad80cfd0c9aeba3fae96110caf50d))
* **viewer:** section cap from the cut outline, hatched, with fat outlines (B10a) ([#680](https://github.com/PartBuddy/partbuddy/issues/680)) ([9e93643](https://github.com/PartBuddy/partbuddy/commit/9e93643f8ad246f122320d73b9e0c451fc4d39c1))
* **viewer:** sorted X-ray, fat dashed hidden edges and fat wireframe lines (B7) ([#676](https://github.com/PartBuddy/partbuddy/issues/676)) ([9629283](https://github.com/PartBuddy/partbuddy/commit/962928347cd761a615cdbaf7c59eb02a40f6f9aa))
* **viewer:** studio look with post-processing, soft shadows and crisp edges (B2, B3, B5) ([#671](https://github.com/PartBuddy/partbuddy/issues/671)) ([ae974c9](https://github.com/PartBuddy/partbuddy/commit/ae974c98f8615c886eb99ec44d80b6aef70ac319))
* **viewer:** toolbar, context menu, selection bar and view cube after the target picture (B6) ([#674](https://github.com/PartBuddy/partbuddy/issues/674)) ([439eb12](https://github.com/PartBuddy/partbuddy/commit/439eb1208a1cadef45cb6a8efcebdeb18133bd95))
* **viewer:** up to three section planes and a handle to pull each (B10b) ([#683](https://github.com/PartBuddy/partbuddy/issues/683)) ([3633f7b](https://github.com/PartBuddy/partbuddy/commit/3633f7b854cfafcfdb9b397108c7a01164026f77))
* **viewer:** view cube turns to neighbouring faces and a quarter round, labels like Fusion (B6) ([#756](https://github.com/PartBuddy/partbuddy/issues/756)) ([341280c](https://github.com/PartBuddy/partbuddy/commit/341280cf886dd2a62e913524e4df8a714b01039a))
* **viewer:** wall thickness map as a fade in the printability colours (B12) ([#710](https://github.com/PartBuddy/partbuddy/issues/710)) ([4b71f8c](https://github.com/PartBuddy/partbuddy/commit/4b71f8cc5a74cdc77c7c064def5dea6d5a94de05))


### Bug Fixes

* **a11y:** busy buttons leave no nameless announcement, red menu rows keep contrast, catalog list reachable by Tab ([#774](https://github.com/PartBuddy/partbuddy/issues/774)) ([ec59e6b](https://github.com/PartBuddy/partbuddy/commit/ec59e6b38c7521706553829913d747cd1fafaa63))
* **assembly:** refuse an order the parts cannot go together in ([#787](https://github.com/PartBuddy/partbuddy/issues/787)) ([bb50e90](https://github.com/PartBuddy/partbuddy/commit/bb50e9002f30aa03c05382ec072b169b83dc5653))
* **assistant:** hand the plan, the brief and the photos over to a fresh conversation ([#681](https://github.com/PartBuddy/partbuddy/issues/681)) ([40a724d](https://github.com/PartBuddy/partbuddy/commit/40a724d610c611297e8760d0e7f0b915ccdb152a))
* **assistant:** name the findings the button has fixed ([#642](https://github.com/PartBuddy/partbuddy/issues/642)) ([1cdd26f](https://github.com/PartBuddy/partbuddy/commit/1cdd26f6917a363456fc3aa27b32b99cfcef3fe4))
* **assistant:** never take away a feature to clear a print finding ([#795](https://github.com/PartBuddy/partbuddy/issues/795)) ([8d4c6a6](https://github.com/PartBuddy/partbuddy/commit/8d4c6a691c4509778c24a913903cbfcccdd171bb))
* **assistant:** stop interrupts the turn and keeps the Claude Code conversation ([#679](https://github.com/PartBuddy/partbuddy/issues/679)) ([b90fe4c](https://github.com/PartBuddy/partbuddy/commit/b90fe4caf5c9b85f3da4f14e3f2896df5932ec28))
* **deps:** update ai sdk ([#706](https://github.com/PartBuddy/partbuddy/issues/706)) ([c7a0929](https://github.com/PartBuddy/partbuddy/commit/c7a0929caa099a7f095613be1bfece498bcc424f))
* **deps:** update dependency clipper2-ts to v2.0.1 ([#708](https://github.com/PartBuddy/partbuddy/issues/708)) ([ae37ac2](https://github.com/PartBuddy/partbuddy/commit/ae37ac2b3a2ecf903d7861a8d5b1cf16e5974c02))
* **deps:** update dependency i18next-icu to v2.7.1 ([#709](https://github.com/PartBuddy/partbuddy/issues/709)) ([c608c3b](https://github.com/PartBuddy/partbuddy/commit/c608c3b76584bd13dfc97e82356282db36d75ed2))
* **deps:** update dependency jose to v6.2.19 ([#712](https://github.com/PartBuddy/partbuddy/issues/712)) ([3ed9527](https://github.com/PartBuddy/partbuddy/commit/3ed95279e4058a2465acece3e42155ac379b121d))
* **deps:** update dependency react-i18next to v18.0.3 ([#713](https://github.com/PartBuddy/partbuddy/issues/713)) ([02691df](https://github.com/PartBuddy/partbuddy/commit/02691dfb2dc346ddf7ab27644a499cf45264f88b))
* **desktop:** keep a test window beside all displays at any size ([#670](https://github.com/PartBuddy/partbuddy/issues/670)) ([e5afc19](https://github.com/PartBuddy/partbuddy/commit/e5afc19b8f2ac199ea2a926942f653cd4c53c0b3))
* findings the assistant cannot hide, project files without conversations ([#797](https://github.com/PartBuddy/partbuddy/issues/797)) ([7f13814](https://github.com/PartBuddy/partbuddy/commit/7f13814b77924c2ed6ef71818d0640e8b0e8dc73))
* **i18n:** keep the language chosen in the session after a reload ([#659](https://github.com/PartBuddy/partbuddy/issues/659)) ([41876f6](https://github.com/PartBuddy/partbuddy/commit/41876f647e43dd74916e2ece0d3349ee91f2b283))
* **mechanism:** find the skin a hinge's rooms leave beside the way to the wall ([#622](https://github.com/PartBuddy/partbuddy/issues/622)) ([8e083f1](https://github.com/PartBuddy/partbuddy/commit/8e083f15773ff808ce5dc6d76a35e2953b1aea4a))
* **print:** keep the print face of a shelled top under the name the face list uses ([#785](https://github.com/PartBuddy/partbuddy/issues/785)) ([6336345](https://github.com/PartBuddy/partbuddy/commit/633634512604c4a226a603a5102207bc53dda642))
* **print:** print check and tolerance assistant fit 1024 x 640, one offer in sight (A17 review) ([#738](https://github.com/PartBuddy/partbuddy/issues/738)) ([0bb91da](https://github.com/PartBuddy/partbuddy/commit/0bb91da2dfdcf2cf5bab42217c278af7a2e0d01c))
* **print:** the catalog list scrolls inside its popover instead of running past it ([#775](https://github.com/PartBuddy/partbuddy/issues/775)) ([0b25897](https://github.com/PartBuddy/partbuddy/commit/0b25897d422ea0257316612cd6bfd4b458f8ae87))
* **print:** tolerance export buttons show without scrolling at 1024 x 640 (A17) ([#733](https://github.com/PartBuddy/partbuddy/issues/733)) ([44690b6](https://github.com/PartBuddy/partbuddy/commit/44690b613c5d8714665e78150f8e867beac67bd4))
* **print:** tolerance step 3 fits 1024 x 640 without scrolling ([#747](https://github.com/PartBuddy/partbuddy/issues/747)) ([59b8a50](https://github.com/PartBuddy/partbuddy/commit/59b8a50d923293fc2d7624e19fe2f1ebcf739c73))
* **shell:** command search gives way whole, findings name their body (A17 rests) ([#739](https://github.com/PartBuddy/partbuddy/issues/739)) ([3060242](https://github.com/PartBuddy/partbuddy/commit/3060242ea0983976349c9e9eae76f4801875c27d))
* **shell:** command search hugs what it shows, tolerance step 3 and finding head tighter at 1024 ([#742](https://github.com/PartBuddy/partbuddy/issues/742)) ([f92b26d](https://github.com/PartBuddy/partbuddy/commit/f92b26d2051e1a5a8e88d607fe189838d7913f02))
* **timeline:** name a step's values without the step in its card ([#635](https://github.com/PartBuddy/partbuddy/issues/635)) ([9a1bea4](https://github.com/PartBuddy/partbuddy/commit/9a1bea4f7da9ea52571edcca082999fc3879fbba))
* **ui:** active tools framed, section buttons labelled, print light clearer while checking ([#779](https://github.com/PartBuddy/partbuddy/issues/779)) ([a43204d](https://github.com/PartBuddy/partbuddy/commit/a43204d33555fff0bdf668040c3a3965f574444b))
* **ui:** ask before deletes that take steps along, Delete key, leader-aware labels, calmer dark pick ([#707](https://github.com/PartBuddy/partbuddy/issues/707)) ([d3cda83](https://github.com/PartBuddy/partbuddy/commit/d3cda831dbedc05b6c2ee1470d38c96c0355b35d))
* **ui:** bold search matches, quiet toggles and keys from the register (W1) ([#691](https://github.com/PartBuddy/partbuddy/issues/691)) ([244ace0](https://github.com/PartBuddy/partbuddy/commit/244ace0268d4f664b9e4b2bdefcbd53587006e58))
* **ui:** camera follow toggle sits under the view cube ([#780](https://github.com/PartBuddy/partbuddy/issues/780)) ([029f27a](https://github.com/PartBuddy/partbuddy/commit/029f27ae4b550b88a0b5e5f91d5f50d4e7e4c528))
* **ui:** context share, OpenCode text, start page load error, sketch discard ask ([#644](https://github.com/PartBuddy/partbuddy/issues/644)) ([ad5af7f](https://github.com/PartBuddy/partbuddy/commit/ad5af7f1b637ef0ad254adcd087d919b489fa7c3))
* **ui:** crash screen stays visible, standard part offered in holes ([#647](https://github.com/PartBuddy/partbuddy/issues/647)) ([ab7a945](https://github.com/PartBuddy/partbuddy/commit/ab7a9450c89139e2968f05efe294dc8fea041a3b))
* **ui:** every popover is a clipping column, its content scrolls inside ([#776](https://github.com/PartBuddy/partbuddy/issues/776)) ([b968058](https://github.com/PartBuddy/partbuddy/commit/b968058d8dc1e44e426edf1c5221e57788abc933))
* **ui:** locked rows carry a lock before their reason, icon rows show their keys, step menu without repeats ([#768](https://github.com/PartBuddy/partbuddy/issues/768)) ([2211f06](https://github.com/PartBuddy/partbuddy/commit/2211f06d678600ecd2b756bb922fd4e9535f2f2e))
* **ui:** macOS Finder wording, tile marked while its menu is open, calm update row (A12/A14) ([#704](https://github.com/PartBuddy/partbuddy/issues/704)) ([b578615](https://github.com/PartBuddy/partbuddy/commit/b578615231dd7ed0ed2977ac42efa3ee2d0082ba))
* **ui:** medium search rows with bold matches, flush unlabelled switch error, gallery spec fix ([#727](https://github.com/PartBuddy/partbuddy/issues/727)) ([931bd02](https://github.com/PartBuddy/partbuddy/commit/931bd0256d1e9d175de2ff2114c2d1928d918c8e))
* **ui:** menu headings, icon sizes, tooltip spike and alert title as the target pictures (W4) ([#764](https://github.com/PartBuddy/partbuddy/issues/764)) ([9a729b3](https://github.com/PartBuddy/partbuddy/commit/9a729b3860b69dfc459589cb75fa8dc2057550fb))
* **ui:** one thin scrollbar everywhere, the tool panels' bar can be dragged ([#777](https://github.com/PartBuddy/partbuddy/issues/777)) ([7f76100](https://github.com/PartBuddy/partbuddy/commit/7f76100c9691e535164e557692362aea8b9a71d9))
* **ui:** re-review of six surfaces: cube bevel and focus ring, danger heading, values with units ([#714](https://github.com/PartBuddy/partbuddy/issues/714)) ([1ae9a49](https://github.com/PartBuddy/partbuddy/commit/1ae9a49d3c866f35d4ee3fac8b86d9e433fb06ce))
* **ui:** scrollbars without arrows, the tool panels' thumb floats over the scene ([#778](https://github.com/PartBuddy/partbuddy/issues/778)) ([7d81cef](https://github.com/PartBuddy/partbuddy/commit/7d81cefadec98776e405d74a696287e0199b077e))
* **ui:** short parameter labels, rolled-back count, test pieces shown large (B8, A17) ([#765](https://github.com/PartBuddy/partbuddy/issues/765)) ([65acb86](https://github.com/PartBuddy/partbuddy/commit/65acb8616b321bc9df85130e3e31a96febfda2e9))
* **ui:** show the title bar search's words whole or not at all ([#666](https://github.com/PartBuddy/partbuddy/issues/666)) ([33f26b4](https://github.com/PartBuddy/partbuddy/commit/33f26b487052c5a600b01096245388f3a9fe2df6))
* **ui:** text actions in the accent, underlined on hover ([#692](https://github.com/PartBuddy/partbuddy/issues/692)) ([cb3a775](https://github.com/PartBuddy/partbuddy/commit/cb3a775d2c1bf0fcd14f93020cb9716a1f571b1d))
* **ui:** the parts tree scrolls as one with sticky heads, the tree menu fits 1024 × 640 ([#767](https://github.com/PartBuddy/partbuddy/issues/767)) ([701d8a2](https://github.com/PartBuddy/partbuddy/commit/701d8a2d8320545efc720b5f4a7185482a3b9dd4))
* **ui:** the print light keeps its width while checking, icon-row tips stand beside the menu ([#766](https://github.com/PartBuddy/partbuddy/issues/766)) ([ed806d1](https://github.com/PartBuddy/partbuddy/commit/ed806d136a811879253cd2c2c4b10bc12d4bac22))
* **ui:** tolerance test pieces picture and guide side by side, clearance steps in the text ([#726](https://github.com/PartBuddy/partbuddy/issues/726)) ([668eb47](https://github.com/PartBuddy/partbuddy/commit/668eb47718402893f92a5cb091792f2c784d6963))
* **ui:** triangle measure keeps arc and labels apart, larger view cube, framed test pieces picture ([#725](https://github.com/PartBuddy/partbuddy/issues/725)) ([243ed3d](https://github.com/PartBuddy/partbuddy/commit/243ed3d73f598dea1e8c04b4c6a39913fb29912a))
* **ui:** usage limit instead of plan, view keys from the registry, true minus at joints (A11/A19b) ([#702](https://github.com/PartBuddy/partbuddy/issues/702)) ([68094a5](https://github.com/PartBuddy/partbuddy/commit/68094a5b5014bc3d5ff6069a9bde83a00adfc331))
* **versions:** the dialog opens at the newest version again ([#772](https://github.com/PartBuddy/partbuddy/issues/772)) ([c38228c](https://github.com/PartBuddy/partbuddy/commit/c38228cb14f6c71dd0dd80793c48b034f45fd268))
* **viewer:** a hovered measure label lights its measure, the leader's rim spares the line (B11) ([#750](https://github.com/PartBuddy/partbuddy/issues/750)) ([7a4bfde](https://github.com/PartBuddy/partbuddy/commit/7a4bfdeee9e5180eb5999e62e1063cb88decc0e1))
* **viewer:** a mostly visible selected face shows no hidden outline beside it (studio look) ([#757](https://github.com/PartBuddy/partbuddy/issues/757)) ([3102987](https://github.com/PartBuddy/partbuddy/commit/31029875328d033f94f874ade88dd0648eaaa701))
* **viewer:** a plain click on a logo picks the whole logo again; the contract spec follows the UI 2027 changes ([#770](https://github.com/PartBuddy/partbuddy/issues/770)) ([ea0b04c](https://github.com/PartBuddy/partbuddy/commit/ea0b04cd41bceeb2508449c4d308e14ae42d524b))
* **viewer:** a selected bore keeps its ring closed and its wall free of deep-shadow specks ([#759](https://github.com/PartBuddy/partbuddy/issues/759)) ([4ff150a](https://github.com/PartBuddy/partbuddy/commit/4ff150ad47b978ccd2d3885f36fba20705531e01))
* **viewer:** a stack of near-equal measurements reads as one card ([#791](https://github.com/PartBuddy/partbuddy/issues/791)) ([5995396](https://github.com/PartBuddy/partbuddy/commit/5995396b5f45ca83b091f39c2e0a99f884a78161))
* **viewer:** build direct-draw shaders after model load, solid selection outline ([#700](https://github.com/PartBuddy/partbuddy/issues/700)) ([1893ba2](https://github.com/PartBuddy/partbuddy/commit/1893ba2155f93c50f35847d54a3b9889f60233fc))
* **viewer:** dark view cube with lighter rims and corners, hidden selection ring quieter in dark ([#762](https://github.com/PartBuddy/partbuddy/issues/762)) ([02fef13](https://github.com/PartBuddy/partbuddy/commit/02fef13cef90f88c182043994ffa112ee9990031))
* **viewer:** drag arrow across a round, ringed like the section grips, kept in view and off the selection bar ([#763](https://github.com/PartBuddy/partbuddy/issues/763)) ([e195316](https://github.com/PartBuddy/partbuddy/commit/e195316dc58e88135ff7ee3aa9ba6fa8652142d2))
* **viewer:** drop the faint feature edges of a far-out part sooner ([#793](https://github.com/PartBuddy/partbuddy/issues/793)) ([4abb608](https://github.com/PartBuddy/partbuddy/commit/4abb6081ca920ef1a209abc2a50f82919b4b5758))
* **viewer:** exploded view clears the buttons, small parts keep their outline ([#789](https://github.com/PartBuddy/partbuddy/issues/789)) ([1880b99](https://github.com/PartBuddy/partbuddy/commit/1880b9975ec1ee8d57c38ccc42d5a34467ffb715))
* **viewer:** finished measure ends rest as small dots, the snap symbol only while placing or lit (B11) ([#752](https://github.com/PartBuddy/partbuddy/issues/752)) ([e0e7a60](https://github.com/PartBuddy/partbuddy/commit/e0e7a6050656fab5065f2b45f9a628c325c4001f))
* **viewer:** grip clear of a hole's ring, no hidden outline without the composer ([#790](https://github.com/PartBuddy/partbuddy/issues/790)) ([b01f231](https://github.com/PartBuddy/partbuddy/commit/b01f231490bdb738fa268eb0ce818a78ec2e41b8))
* **viewer:** hold the move handle back until a pull on it works ([#629](https://github.com/PartBuddy/partbuddy/issues/629)) ([31ba5e5](https://github.com/PartBuddy/partbuddy/commit/31ba5e557654fe222a5da3ec849c932f5fd67c40))
* **viewer:** keep measure leaders short, box select in the status hint, clear label icons ([#723](https://github.com/PartBuddy/partbuddy/issues/723)) ([3229dd8](https://github.com/PartBuddy/partbuddy/commit/3229dd8178e90733aefd3d6f2e327cfc42482739))
* **viewer:** keep the exploded view well clear of the cube's camera switch ([#796](https://github.com/PartBuddy/partbuddy/issues/796)) ([820e4c2](https://github.com/PartBuddy/partbuddy/commit/820e4c2da41d5f255db7c90ef3650a98be641a0f))
* **viewer:** keep zoomed-out parts readable with faint thin edges ([#788](https://github.com/PartBuddy/partbuddy/issues/788)) ([a98652e](https://github.com/PartBuddy/partbuddy/commit/a98652e97db2fd30c5ffbc7e870e84635b88dccd))
* **viewer:** leave out near-invisible feature edges of a far-out part ([#794](https://github.com/PartBuddy/partbuddy/issues/794)) ([b0483be](https://github.com/PartBuddy/partbuddy/commit/b0483bee7b98cf56411300c57a4e589b0d472469))
* **viewer:** light blue selection fill mixed in sRGB before the tone curve, rebuild time in seconds ([#720](https://github.com/PartBuddy/partbuddy/issues/720)) ([c6c1706](https://github.com/PartBuddy/partbuddy/commit/c6c170636f31ea99dcc450d91beba6e8484753c0))
* **viewer:** make a pull on the move handle move the body ([#630](https://github.com/PartBuddy/partbuddy/issues/630)) ([76b621c](https://github.com/PartBuddy/partbuddy/commit/76b621cd965f74933d13a95d3d98169afa6c7e98))
* **viewer:** measure label stack stays inside the view, off its bars (B11) ([#741](https://github.com/PartBuddy/partbuddy/issues/741)) ([3fdc552](https://github.com/PartBuddy/partbuddy/commit/3fdc552ba9246b3f56eca6de9fbbdb3529bb8681))
* **viewer:** measure lines on a rim in the view background so they read on a grey part in dark ([#730](https://github.com/PartBuddy/partbuddy/issues/730)) ([34d1b7c](https://github.com/PartBuddy/partbuddy/commit/34d1b7cdbcb8afaaf179b831a871ac2016830f03))
* **viewer:** measures lying on one another stack as one callout, labels keep off the axis triad (B11) ([#743](https://github.com/PartBuddy/partbuddy/issues/743)) ([410e963](https://github.com/PartBuddy/partbuddy/commit/410e963417b3bd5c0c24b2f7457b7b0c8f11117e))
* **viewer:** mesh small bodies no finer than 0.01 mm in the view ([#690](https://github.com/PartBuddy/partbuddy/issues/690)) ([afdba68](https://github.com/PartBuddy/partbuddy/commit/afdba680e993c48b7c87b2320cc639907782c900))
* **viewer:** overlap the tiles of a 2x/4x picture so the occlusion shows no seams (B13) ([#721](https://github.com/PartBuddy/partbuddy/issues/721)) ([46ccafe](https://github.com/PartBuddy/partbuddy/commit/46ccafe3c29b38f08e28cbf204ef559bd78abb4d))
* **viewer:** parts stay in view and unspeckled, explosions follow their counterparts ([#782](https://github.com/PartBuddy/partbuddy/issues/782)) ([66feeca](https://github.com/PartBuddy/partbuddy/commit/66feeca662d7ffe6f67e0f9180875ecb47cc05a5))
* **viewer:** quiet stripes far out, larger assembly framing, free step label, softer grid ([#784](https://github.com/PartBuddy/partbuddy/issues/784)) ([69bea4b](https://github.com/PartBuddy/partbuddy/commit/69bea4b8cba7a39b90a3bb5c7664d180964f3e97))
* **viewer:** round screen-space angle arc with dimension arrowheads, labels clear of measure lines ([#724](https://github.com/PartBuddy/partbuddy/issues/724)) ([36a9dee](https://github.com/PartBuddy/partbuddy/commit/36a9deedc51a99d462fc7ba16047d714127945ab))
* **viewer:** section handle foot stays round seen edge-on, arrow ringed, lighter numbers (B10) ([#754](https://github.com/PartBuddy/partbuddy/issues/754)) ([4057b1c](https://github.com/PartBuddy/partbuddy/commit/4057b1c157ac7eeeed33ab11d841cb22f913df82))
* **viewer:** section handle shows its direction along the normal, bright rim in dark (B10) ([#744](https://github.com/PartBuddy/partbuddy/issues/744)) ([f54c5ea](https://github.com/PartBuddy/partbuddy/commit/f54c5ea72f3b09a6927311338441b19252fac68b))
* **viewer:** section handles point to the kept side with their number past the tip (B10 rests) ([#735](https://github.com/PartBuddy/partbuddy/issues/735)) ([21125f8](https://github.com/PartBuddy/partbuddy/commit/21125f8dd94657bcefeb86c7b32c40a54ca3c351))
* **viewer:** section handles stand on a foot, light up with their plane and row (B10 fidelity) ([#736](https://github.com/PartBuddy/partbuddy/issues/736)) ([750e7d3](https://github.com/PartBuddy/partbuddy/commit/750e7d3747716721f609fd0292f993518c6bf842))
* **viewer:** section numbers keep off plane traces and the line through the bodies' middle (B10) ([#758](https://github.com/PartBuddy/partbuddy/issues/758)) ([733101f](https://github.com/PartBuddy/partbuddy/commit/733101f78184086505586160fc81479957947af8))
* **viewer:** section numbers pick their side in the current frame, a little lighter ([#792](https://github.com/PartBuddy/partbuddy/issues/792)) ([e60a98a](https://github.com/PartBuddy/partbuddy/commit/e60a98a11910a9e9d711ea5eeb3261bf7b5fd6bd))
* **viewer:** section numbers sit at their handle's foot, away from the others (B10) ([#751](https://github.com/PartBuddy/partbuddy/issues/751)) ([a59cc04](https://github.com/PartBuddy/partbuddy/commit/a59cc0448565343f311f4600077edbea0db80388))
* **viewer:** selection ring mostly inside the face, vivid in dark (B3 rests) ([#734](https://github.com/PartBuddy/partbuddy/issues/734)) ([6c807c7](https://github.com/PartBuddy/partbuddy/commit/6c807c76a5c4d79500ab7cf261faf095eb461be4))
* **viewer:** smooth the wall thickness map, floors and wedge tips as the check, true violet (B12) ([#711](https://github.com/PartBuddy/partbuddy/issues/711)) ([3013e75](https://github.com/PartBuddy/partbuddy/commit/3013e75b6d387d5fa94768b81f0a718880fdeee4))
* **viewer:** the drag arrow of a small bore sits beside it, not on it ([#760](https://github.com/PartBuddy/partbuddy/issues/760)) ([6ede0dc](https://github.com/PartBuddy/partbuddy/commit/6ede0dc1234a81fd70bf9cfc66973a191123dbab))
* **viewer:** the S key takes a picture while presenting (B13) ([#732](https://github.com/PartBuddy/partbuddy/issues/732)) ([83b254f](https://github.com/PartBuddy/partbuddy/commit/83b254f31418c0d509a0182371d2c3f8652bb20f))
* **viewer:** tool panels scroll above the status bar at 1024, panel heads as menu groups, a dimensions icon ([#769](https://github.com/PartBuddy/partbuddy/issues/769)) ([ff92838](https://github.com/PartBuddy/partbuddy/commit/ff92838dec14f1de0108f51f4fa0ad2eae86211e))
* **viewer:** view cube arrows by keyboard, corners and faces read as zones, roll survives the projection (B6) ([#761](https://github.com/PartBuddy/partbuddy/issues/761)) ([517d24e](https://github.com/PartBuddy/partbuddy/commit/517d24eb613b35be2dc73e6dc6eded86f3faf3e7))
* **viewer:** wall legend starts with the full thin-wall colour so the fade reads in dark ([#728](https://github.com/PartBuddy/partbuddy/issues/728)) ([f1f8abc](https://github.com/PartBuddy/partbuddy/commit/f1f8abc747d37c5d384c2b424dd38330d42f4156))
* **viewer:** while Ctrl, Shift or Cmd is held, the dock lets the click through to the face under it ([8e3a4ec](https://github.com/PartBuddy/partbuddy/commit/8e3a4ec69b1e3189e5c4fcaf243529e8fd86fa75))


### Performance

* **home:** the start page picture waits for an idle GPU, not in the renderer ([#749](https://github.com/PartBuddy/partbuddy/issues/749)) ([303a64c](https://github.com/PartBuddy/partbuddy/commit/303a64c22f9f88c12b67bbc36a7c109ed66eb23f))
* **print:** the ready-to-print check runs in a worker, off the UI thread ([#755](https://github.com/PartBuddy/partbuddy/issues/755)) ([6f205b5](https://github.com/PartBuddy/partbuddy/commit/6f205b56babdfc1965506e6bfd7708153c72c14c))
* **viewer:** build the hover pick trees while idle, longer limit for the version pruning test ([#698](https://github.com/PartBuddy/partbuddy/issues/698)) ([500186b](https://github.com/PartBuddy/partbuddy/commit/500186ba245c821c978cd209b80b52a3f0b704b1))
* **viewer:** hover and picking without rebuilding colour buffers (B4) ([#675](https://github.com/PartBuddy/partbuddy/issues/675)) ([d055803](https://github.com/PartBuddy/partbuddy/commit/d0558030d823ab22e31bd465759af928b331ec4a))
* **viewer:** pictures draw in larger tiles, 4x on an iGPU in half the time (B13) ([#745](https://github.com/PartBuddy/partbuddy/issues/745)) ([f5db5e5](https://github.com/PartBuddy/partbuddy/commit/f5db5e5629793aa1a857f5204ce9940a74074b55))
* **viewer:** read the graphics before the GPU gets busy, check prints when idle ([#753](https://github.com/PartBuddy/partbuddy/issues/753)) ([fdf6c11](https://github.com/PartBuddy/partbuddy/commit/fdf6c116004f7d2e6c8c8cc0cce48b00b2442ef2))
* **viewer:** selection ring keeps its mask while only the hover changes ([#737](https://github.com/PartBuddy/partbuddy/issues/737)) ([8e9cb34](https://github.com/PartBuddy/partbuddy/commit/8e9cb344bdb516634475c95226fd918c30104ef8))

## [0.3.17](https://github.com/PartBuddy/partbuddy/compare/v0.3.16...v0.3.17) (2026-12-04)


### Features

* **solidcraft:** recommend SolidCraft 0.54.1 and let the assistant use its new commands (vertex chamfer, cam, 3D blend curve, hole, machinability, sweep-clearance and tolerance checks) ([79b7f86](https://github.com/PartBuddy/partbuddy/commit/79b7f869233ddd80bb33ae1973a594b2ba3d3ca8))


### Bug Fixes

* **chatgpt:** the browser page after signing in says the authorization arrived, not that the sign-in is done, until PartBuddy has verified it ([c7242d4](https://github.com/PartBuddy/partbuddy/commit/c7242d451abcfa39b099b7522136f546433e77b7))
* **check:** measure the wall beside a rounded shell corner along its whole face ([#612](https://github.com/PartBuddy/partbuddy/issues/612)) ([38cef4e](https://github.com/PartBuddy/partbuddy/commit/38cef4e5b3b487dcd945eecf2df55db0c9e09b77))
* **deps:** lift tar to 7.5.24 and accept its tar-8-only advisories ([#611](https://github.com/PartBuddy/partbuddy/issues/611)) ([e081887](https://github.com/PartBuddy/partbuddy/commit/e081887fee15c63f96139b45bd072ff26e354fd0))
* **settings:** call the system choice "Like the system", not "Like Windows" ([#613](https://github.com/PartBuddy/partbuddy/issues/613)) ([686dc18](https://github.com/PartBuddy/partbuddy/commit/686dc18bcd8b80ed77ba54e626c5a0e5ecf2bcad))

## [0.3.16](https://github.com/PartBuddy/partbuddy/compare/v0.3.15...v0.3.16) (2026-12-01)


### Features

* **blocks:** let the assistant choose the font of a text ([#605](https://github.com/PartBuddy/partbuddy/issues/605)) ([b085cee](https://github.com/PartBuddy/partbuddy/commit/b085ceea9e69e3564c6a7963f317fbf73610a6c5))


### Bug Fixes

* **check:** count a rounded round rim as a treated edge ([#603](https://github.com/PartBuddy/partbuddy/issues/603)) ([b826958](https://github.com/PartBuddy/partbuddy/commit/b8269581b4565281b78d16f5e36e4e53143b47a3))
* **deps:** pin cross-spawn 7.1.2 for GHSA-ghv9-86vm-4v8m ([#606](https://github.com/PartBuddy/partbuddy/issues/606)) ([7db180e](https://github.com/PartBuddy/partbuddy/commit/7db180ef98328354b9783aa3665493baa4b2a674))
* **import:** hide construction surfaces a STEP file brings beside its part ([#607](https://github.com/PartBuddy/partbuddy/issues/607)) ([0439653](https://github.com/PartBuddy/partbuddy/commit/04396533401ddf6cfb9a5684a3ddd752c7bc8ad9))

## [0.3.15](https://github.com/PartBuddy/partbuddy/compare/v0.3.14...v0.3.15) (2026-12-01)


### Features

* **mechanism:** plug two plates together with tabs in slots ([#600](https://github.com/PartBuddy/partbuddy/issues/600)) ([00c3d1c](https://github.com/PartBuddy/partbuddy/commit/00c3d1cf2b1547e3a817fdae67043543acc9fac8))


### Bug Fixes

* **deps:** update ai sdk ([#598](https://github.com/PartBuddy/partbuddy/issues/598)) ([39ffb18](https://github.com/PartBuddy/partbuddy/commit/39ffb18c3abc51a4fc33b86b916f824742696876))

## [0.3.14](https://github.com/PartBuddy/partbuddy/compare/v0.3.13...v0.3.14) (2026-11-25)


### Features

* **blocks:** put text and logos on a round wall through the form ([#589](https://github.com/PartBuddy/partbuddy/issues/589)) ([08b45ec](https://github.com/PartBuddy/partbuddy/commit/08b45ec901581f244478025a5488a821c29d85a9))
* **blocks:** write text onto a round wall ([#585](https://github.com/PartBuddy/partbuddy/issues/585)) ([e648a2b](https://github.com/PartBuddy/partbuddy/commit/e648a2baef312bde282c4e0330d4fa0654cc1dcf))
* **check:** warn of screw holes in two parts that nearly line up ([#586](https://github.com/PartBuddy/partbuddy/issues/586)) ([f6ac1c1](https://github.com/PartBuddy/partbuddy/commit/f6ac1c189e1cdbb67528552d56813de97808d5cb))
* **import:** convert a mesh over SolidCraft's triangle limit to faces ([#588](https://github.com/PartBuddy/partbuddy/issues/588)) ([1fb5ec4](https://github.com/PartBuddy/partbuddy/commit/1fb5ec4463563e863bbe8c80a24514ed30db751a))


### Bug Fixes

* **assistant:** let undo go back several steps, keep snap off hinged lids ([#579](https://github.com/PartBuddy/partbuddy/issues/579)) ([2cb5c02](https://github.com/PartBuddy/partbuddy/commit/2cb5c0229ac379f0f06d7cd0b55dae0a5471b4f9))
* **blocks:** lay round-wall text onto the wall, keep internal marks out of the answer ([#592](https://github.com/PartBuddy/partbuddy/issues/592)) ([812c627](https://github.com/PartBuddy/partbuddy/commit/812c627f6b55e23be80bfbc1a77a2052d8cd404d))
* **blocks:** say when a text or logo does not fit on its face ([#581](https://github.com/PartBuddy/partbuddy/issues/581)) ([ca934cd](https://github.com/PartBuddy/partbuddy/commit/ca934cd16364238dc0c81ccfe26aafcc1fd198be))
* **check:** count an upright round wall as wall, hide the sketch of round text ([#591](https://github.com/PartBuddy/partbuddy/issues/591)) ([5b9fb4d](https://github.com/PartBuddy/partbuddy/commit/5b9fb4d808de3ad8a3e32cb4e0adba4248e903a3))
* **check:** drop the import's "shell not closed" warning once the part is closed ([#593](https://github.com/PartBuddy/partbuddy/issues/593)) ([e76df3a](https://github.com/PartBuddy/partbuddy/commit/e76df3a05e9f7471d7268f29e4f313fbaa32ebce))
* **mechanism:** take a mechanism back when one of its cuts misses the part ([#584](https://github.com/PartBuddy/partbuddy/issues/584)) ([edeeca1](https://github.com/PartBuddy/partbuddy/commit/edeeca1e10d81f020706b7947efeb30aa9e0e4e8))
* **repair:** patch the holes by hand where body.repair refuses ([#590](https://github.com/PartBuddy/partbuddy/issues/590)) ([7e01570](https://github.com/PartBuddy/partbuddy/commit/7e01570a9313b5824aa571998c3cb45f25895d3e))

## [0.3.13](https://github.com/PartBuddy/partbuddy/compare/v0.3.12...v0.3.13) (2026-11-23)


### Bug Fixes

* **check:** count only the overhang the finding counts in a body's measures ([#573](https://github.com/PartBuddy/partbuddy/issues/573)) ([cf6ba3f](https://github.com/PartBuddy/partbuddy/commit/cf6ba3fb9ca7e7148e24b2d4cca318b39b585eae))
* **check:** parts of the assembly order may touch ([#576](https://github.com/PartBuddy/partbuddy/issues/576)) ([a9e09d4](https://github.com/PartBuddy/partbuddy/commit/a9e09d4cf753c91c51c19e9fb495d301c2bb870f))
* **check:** tell free-standing square posts under 3 mm ([#577](https://github.com/PartBuddy/partbuddy/issues/577)) ([3123847](https://github.com/PartBuddy/partbuddy/commit/31238477b3d1cffcc9f9b17d723d809099beaf46))
* **mechanism:** say what the peg and snap tools really measured ([#574](https://github.com/PartBuddy/partbuddy/issues/574)) ([da20a84](https://github.com/PartBuddy/partbuddy/commit/da20a84fc8aef560e04ce6dca4096eb423e7f3ef))

## [0.3.12](https://github.com/PartBuddy/partbuddy/compare/v0.3.11...v0.3.12) (2026-11-23)


### Bug Fixes

* **assistant:** partbuddy_view waits for a check that is still running ([#569](https://github.com/PartBuddy/partbuddy/issues/569)) ([ccd6865](https://github.com/PartBuddy/partbuddy/commit/ccd68653bd314eeda78b60adbf09f41388c870e3))
* **mechanism:** keep the hinge's joint again in the batch that remakes the lid's knuckles ([#571](https://github.com/PartBuddy/partbuddy/issues/571)) ([ca1101a](https://github.com/PartBuddy/partbuddy/commit/ca1101aa9c5bd280bf76623d934b8cc0d4565dd8))

## [0.3.11](https://github.com/PartBuddy/partbuddy/compare/v0.3.10...v0.3.11) (2026-11-22)


### Bug Fixes

* **deps:** update ai sdk ([#562](https://github.com/PartBuddy/partbuddy/issues/562)) ([e446a83](https://github.com/PartBuddy/partbuddy/commit/e446a83bf8673f4d403863c46b021809b27499f8))
* **deps:** update dependency @tabler/icons-react to v3.52.0 ([#555](https://github.com/PartBuddy/partbuddy/issues/555)) ([5e349cc](https://github.com/PartBuddy/partbuddy/commit/5e349cc7172b317ea1215193a4947bf12fd3c81f))
* **deps:** update dependency dockview-react to v8.9.0 ([#556](https://github.com/PartBuddy/partbuddy/issues/556)) ([5a51d96](https://github.com/PartBuddy/partbuddy/commit/5a51d96f8bcd9f43c8dd8fdacc7bc38b0a56ee19))
* **deps:** update dependency i18next to v27.1.2 ([#557](https://github.com/PartBuddy/partbuddy/issues/557)) ([48017a4](https://github.com/PartBuddy/partbuddy/commit/48017a4bebf821d41c7b96e3f153437387de7ee8))
* **deps:** update dependency react-hotkeys-hook to v5.4.0 ([#558](https://github.com/PartBuddy/partbuddy/issues/558)) ([f0e3bb1](https://github.com/PartBuddy/partbuddy/commit/f0e3bb1c16790dffe229ddc682be6dc692d3d62e))
* **home:** the renamed open project keeps its "open now" mark ([#567](https://github.com/PartBuddy/partbuddy/issues/567)) ([22f3f5d](https://github.com/PartBuddy/partbuddy/commit/22f3f5dea4f4c4da47a81126691a03e444a4b534))
* **mechanism:** number the hinge steps a closure makes again ([#563](https://github.com/PartBuddy/partbuddy/issues/563)) ([3df83d1](https://github.com/PartBuddy/partbuddy/commit/3df83d140bbfbc04f62b663d7c05e4c32efb5671))
* **structure:** the hidden eye takes no room, so a body keeps its name ([#566](https://github.com/PartBuddy/partbuddy/issues/566)) ([6f0b776](https://github.com/PartBuddy/partbuddy/commit/6f0b77680e08d847a67ca5c866845a5b0280095a))
* **ui:** use spacing steps Tailwind generates, so the toast sits above the timeline ([#565](https://github.com/PartBuddy/partbuddy/issues/565)) ([e0381c8](https://github.com/PartBuddy/partbuddy/commit/e0381c815d2b990f322536d1a6b9a79eddc837ac))


### Performance

* **mechanism:** shorten the tool description by 41 % ([#564](https://github.com/PartBuddy/partbuddy/issues/564)) ([1b5f77d](https://github.com/PartBuddy/partbuddy/commit/1b5f77de194ffd168a0ffaab164b7e421d6bb64b))

## [0.3.10](https://github.com/PartBuddy/partbuddy/compare/v0.3.9...v0.3.10) (2026-11-22)


### Features

* hint at pins and posts under 3 mm in the print check ([#542](https://github.com/PartBuddy/partbuddy/issues/542)) ([90e7b60](https://github.com/PartBuddy/partbuddy/commit/90e7b60be9ad60cd9ecfb61228f136d21c7a55e7))
* repair an open imported part from the structure tree ([#538](https://github.com/PartBuddy/partbuddy/issues/538)) ([1c8e5b9](https://github.com/PartBuddy/partbuddy/commit/1c8e5b98badfadc8c38e7862a346b24a6b878968))


### Bug Fixes

* do not run a solidcraft older than the minimum ([#523](https://github.com/PartBuddy/partbuddy/issues/523)) ([17e100c](https://github.com/PartBuddy/partbuddy/commit/17e100cb5803ea2ef1e1730c25bb04e60809542c))
* give a snap closure's lip the material's slide fit as its room ([#539](https://github.com/PartBuddy/partbuddy/issues/539)) ([7f66d52](https://github.com/PartBuddy/partbuddy/commit/7f66d52c938ea8871ce5c683d98479bbf5b7aa47))
* grow the least gap of a guide and a screw lid with a wider nozzle ([#533](https://github.com/PartBuddy/partbuddy/issues/533)) ([0f0384a](https://github.com/PartBuddy/partbuddy/commit/0f0384ae34c50a4642acf2fd4224edb7b65079bc))
* lay a part without the bed margin when the plate view leaves it off ([#527](https://github.com/PartBuddy/partbuddy/issues/527)) ([a20be8e](https://github.com/PartBuddy/partbuddy/commit/a20be8e9cca380133636e497d4de497a4939a87b))
* leave one layer over the screw hole of a nut pocket that opens down ([#543](https://github.com/PartBuddy/partbuddy/issues/543)) ([ed07237](https://github.com/PartBuddy/partbuddy/commit/ed0723773cb2555813460563d461504b9650016c))
* let only the user switch a feature off in the timeline ([#537](https://github.com/PartBuddy/partbuddy/issues/537)) ([ba80abe](https://github.com/PartBuddy/partbuddy/commit/ba80abeb2f0d99e5f75be40fb543476e6d41fbc6))
* measure the plastic round a modelled thread before drilling it ([#524](https://github.com/PartBuddy/partbuddy/issues/524)) ([7546f97](https://github.com/PartBuddy/partbuddy/commit/7546f97cb130bdc32610cfba9650703332f09839))
* no ready verdict while a measure failed or the check is behind ([#522](https://github.com/PartBuddy/partbuddy/issues/522)) ([a22ce42](https://github.com/PartBuddy/partbuddy/commit/a22ce4272111370a305ed118a024543e75f7ef91))
* say a body without faces is not checked instead of reading ready ([#520](https://github.com/PartBuddy/partbuddy/issues/520)) ([c9bb22a](https://github.com/PartBuddy/partbuddy/commit/c9bb22abcec73efc8456940d7846c73e9a93ca19))
* say at a coupled joint that it is coupled in the view only ([#546](https://github.com/PartBuddy/partbuddy/issues/546)) ([361c1a1](https://github.com/PartBuddy/partbuddy/commit/361c1a18f416fd628178d0d1ed36806a493cf3b9))
* say what the fit comb and the overhang staircase do not measure ([#545](https://github.com/PartBuddy/partbuddy/issues/545)) ([2b4df77](https://github.com/PartBuddy/partbuddy/commit/2b4df77e51a6e58fe82a5e90b01d48efb97b859c))
* show a mesh's size after import and the volume change of a conversion ([#535](https://github.com/PartBuddy/partbuddy/issues/535)) ([5e6e6b5](https://github.com/PartBuddy/partbuddy/commit/5e6e6b57c6cca0b7b37dbed0ca32fc0802380758))
* size snap and latch arms to hold printed standing ([#529](https://github.com/PartBuddy/partbuddy/issues/529)) ([083b7af](https://github.com/PartBuddy/partbuddy/commit/083b7afc11ccd7493fc25e48db2b6b38cf3ee298))
* tell the assistant how to mark its own print-in-place joint ([#544](https://github.com/PartBuddy/partbuddy/issues/544)) ([2fda932](https://github.com/PartBuddy/partbuddy/commit/2fda9320cf18640edd50090aecd9f4a5d5a69ab2))
* tell the assistant the printer's own error is not in unmeasured fits ([#534](https://github.com/PartBuddy/partbuddy/issues/534)) ([2f2811e](https://github.com/PartBuddy/partbuddy/commit/2f2811ed73ad50a75b976084d6d1524013a35b4e))
* tell the assistant when a resized standard part grew into its hole ([#541](https://github.com/PartBuddy/partbuddy/issues/541)) ([28fb58c](https://github.com/PartBuddy/partbuddy/commit/28fb58ce67623a8cb477564b44d19100b76d6532))
* the light names hidden bodies and waits for parts still being built ([#532](https://github.com/PartBuddy/partbuddy/issues/532)) ([1e1a2ca](https://github.com/PartBuddy/partbuddy/commit/1e1a2caa47aaaea17f974c3b336462c268af4572))
* wait for the assistant before export, sharing, slicer and visibility ([#519](https://github.com/PartBuddy/partbuddy/issues/519)) ([e1e5675](https://github.com/PartBuddy/partbuddy/commit/e1e567555988f8f1d5a1b8c57653ec10f292c4e7))
* warn of sharp fins under 30 degrees as thin walls ([#530](https://github.com/PartBuddy/partbuddy/issues/530)) ([9be55e9](https://github.com/PartBuddy/partbuddy/commit/9be55e908d955b01e51b4c3e12cf3d1194df0a35))


### Performance

* log the time of each step of a slow block preview ([#528](https://github.com/PartBuddy/partbuddy/issues/528)) ([98e8bf6](https://github.com/PartBuddy/partbuddy/commit/98e8bf65be9f465cec3f166e29bdbeea17254b00))

## [0.3.9](https://github.com/PartBuddy/partbuddy/compare/v0.3.8...v0.3.9) (2026-11-21)


### Bug Fixes

* allow code mode's execute so opencode can reach partbuddy's tools ([#514](https://github.com/PartBuddy/partbuddy/issues/514)) ([33b448a](https://github.com/PartBuddy/partbuddy/commit/33b448a3c8732793fd7fc6143cda9cdcab96f0b4))

## [0.3.8](https://github.com/PartBuddy/partbuddy/compare/v0.3.7...v0.3.8) (2026-11-19)


### Features

* add opencode as a fourth assistant route over ACP ([#504](https://github.com/PartBuddy/partbuddy/issues/504)) ([113cb59](https://github.com/PartBuddy/partbuddy/commit/113cb594a829bb81abc00a9dea5fb2cd812e71f0))
* open the opencode sign-in in a terminal on macos and linux ([#507](https://github.com/PartBuddy/partbuddy/issues/507)) ([97d30fc](https://github.com/PartBuddy/partbuddy/commit/97d30fc12b2196bce16da543478081ec548d2263))
* recommend SolidCraft 0.44.1 ([ebea465](https://github.com/PartBuddy/partbuddy/commit/ebea46588be15a5f8db44fb81f27bd94dc8807e7))
* show opencode's web search and page reads as research cards ([#506](https://github.com/PartBuddy/partbuddy/issues/506)) ([3fe78e8](https://github.com/PartBuddy/partbuddy/commit/3fe78e88960bc8df3aba8a5e8626878037f7fa1a))


### Bug Fixes

* logos follow SolidCraft 0.44, which refuses a feature name twice ([ebea465](https://github.com/PartBuddy/partbuddy/commit/ebea46588be15a5f8db44fb81f27bd94dc8807e7))
* name an unserved model and the provider's limit on the opencode route ([#510](https://github.com/PartBuddy/partbuddy/issues/510)) ([1bc3bcc](https://github.com/PartBuddy/partbuddy/commit/1bc3bcc5e1ef75d5f47200adafe497738849166d))
* show all models opencode offers, not only the first 30 ([#509](https://github.com/PartBuddy/partbuddy/issues/509)) ([ce92e30](https://github.com/PartBuddy/partbuddy/commit/ce92e30d980d0e7853efcdf46a32dc1d914dd286))

## [0.3.7](https://github.com/PartBuddy/partbuddy/compare/v0.3.6...v0.3.7) (2026-11-17)


### Bug Fixes

* **deps:** update dependency ai to v7.0.166 ([#463](https://github.com/PartBuddy/partbuddy/issues/463)) ([939a9bf](https://github.com/PartBuddy/partbuddy/commit/939a9bf791075facb85f688fae161efbd71f7055))
* **deps:** update dependency intl-messageformat to v12.1.5 ([#461](https://github.com/PartBuddy/partbuddy/issues/461)) ([245c522](https://github.com/PartBuddy/partbuddy/commit/245c522e53a086a35a6ba0121fecf3cdafb62bca))
* **deps:** update dependency jose to v6.2.17 ([#462](https://github.com/PartBuddy/partbuddy/issues/462)) ([0d44002](https://github.com/PartBuddy/partbuddy/commit/0d440028ac1a41d79b8cfd6cd1bfc2f0a314b7d7))
* **deps:** update dependency react-i18next to v18.0.1 ([#464](https://github.com/PartBuddy/partbuddy/issues/464)) ([54765cc](https://github.com/PartBuddy/partbuddy/commit/54765cc192a2da28e28bd23883364dfa3f672a13))
* keep the sign-in above the chat so a long chat no longer hides it ([#501](https://github.com/PartBuddy/partbuddy/issues/501)) ([1bc14c1](https://github.com/PartBuddy/partbuddy/commit/1bc14c1b1b8c1c972317c40f6d475297ce834c33))

## [0.3.6](https://github.com/PartBuddy/partbuddy/compare/v0.3.5...v0.3.6) (2026-11-16)


### Features

* choose one particular graphics card for the 3D view on Windows ([#495](https://github.com/PartBuddy/partbuddy/issues/495)) ([10c67cb](https://github.com/PartBuddy/partbuddy/commit/10c67cb418e2dc30ecad4170ce5719b680cfe8b8))
* choose the graphics card, or drawing without it, for the 3D view ([#493](https://github.com/PartBuddy/partbuddy/issues/493)) ([eb4df49](https://github.com/PartBuddy/partbuddy/commit/eb4df49061d429afd79e39064936696a71306c23))
* the settings say what the 3D view draws with, with frame counters over the view ([#491](https://github.com/PartBuddy/partbuddy/issues/491)) ([43b32ac](https://github.com/PartBuddy/partbuddy/commit/43b32ace1a5c7957c6dd80e479ab226d8851efff))
* three display quality profiles for the 3D view ([#492](https://github.com/PartBuddy/partbuddy/issues/492)) ([d4b7166](https://github.com/PartBuddy/partbuddy/commit/d4b7166770953173667214a9db99477a465396fb))


### Bug Fixes

* the open sketch sheet follows a theme switch ([#490](https://github.com/PartBuddy/partbuddy/issues/490)) ([f6ff3bd](https://github.com/PartBuddy/partbuddy/commit/f6ff3bda536de6f9b971a75708982820143b5d23))


### Performance

* the 3D view draws only while something changes or moves ([#487](https://github.com/PartBuddy/partbuddy/issues/487)) ([34f8328](https://github.com/PartBuddy/partbuddy/commit/34f8328a704e942b9d564416d6532d757a31c42e))

## [0.3.5](https://github.com/PartBuddy/partbuddy/compare/v0.3.4...v0.3.5) (2026-11-16)


### Bug Fixes

* a crashed SolidCraft starts again, and nothing waits on it meanwhile ([#477](https://github.com/PartBuddy/partbuddy/issues/477)) ([94fa7a2](https://github.com/PartBuddy/partbuddy/commit/94fa7a283a9c807938c9803f2650b95b4c2cb608))
* a failed turn names a used-up plan, a lost connection or its reason ([#473](https://github.com/PartBuddy/partbuddy/issues/473)) ([118f618](https://github.com/PartBuddy/partbuddy/commit/118f6180f93125bc1c939f0f6120c561beec68f8))
* a mesh row reads as its name, with a space between name and kind ([#481](https://github.com/PartBuddy/partbuddy/issues/481)) ([c370ebd](https://github.com/PartBuddy/partbuddy/commit/c370ebdaad36f686494450c0b38cfc480dc36c68))
* a short model chip, readable names and a dark sketch sheet ([#476](https://github.com/PartBuddy/partbuddy/issues/476)) ([2e38f81](https://github.com/PartBuddy/partbuddy/commit/2e38f81f83c9e121205179b4eebc65959139059c))
* escape closes a dialog from its close button, view cube focus ring, ? for shortcuts ([#472](https://github.com/PartBuddy/partbuddy/issues/472)) ([6ae0655](https://github.com/PartBuddy/partbuddy/commit/6ae065538268da3a201d3305d0a5aa2afc6f6f98))
* exports say where they went, a green check leads to the slicer ([#475](https://github.com/PartBuddy/partbuddy/issues/475)) ([d026c48](https://github.com/PartBuddy/partbuddy/commit/d026c48cd502f43a20cf64674864bd1b4615653d))
* first start offers the sign-in, start page leads to a first part ([#474](https://github.com/PartBuddy/partbuddy/issues/474)) ([8b75970](https://github.com/PartBuddy/partbuddy/commit/8b75970547c2589b3a8f824a584e4711b9f3d267))
* one check-again in the first start, a mesh row says it is a mesh ([#480](https://github.com/PartBuddy/partbuddy/issues/480)) ([ed28061](https://github.com/PartBuddy/partbuddy/commit/ed280615f1c723cc29a63289af98d7d86712eb4e))
* one word per thing in the interface, and shorter hints ([#478](https://github.com/PartBuddy/partbuddy/issues/478)) ([beca89f](https://github.com/PartBuddy/partbuddy/commit/beca89fee49b6d876c934e79b952d7aeae3533aa))
* plain placeholders, parameter names in the chat, a chat start for an open part ([#470](https://github.com/PartBuddy/partbuddy/issues/470)) ([519683d](https://github.com/PartBuddy/partbuddy/commit/519683dcc5fdb11ee625a796fa85cf593189f719))
* the versions dialog keeps the focus while it saves, a crash soon after a switch restarts ([#479](https://github.com/PartBuddy/partbuddy/issues/479)) ([574ecb9](https://github.com/PartBuddy/partbuddy/commit/574ecb9b37bb8f5ac20805cb6869d4c08b03955f))

## [0.3.4](https://github.com/PartBuddy/partbuddy/compare/v0.3.3...v0.3.4) (2026-11-16)


### Features

* a new version shows a notice, and the mac app tells of it too ([#467](https://github.com/PartBuddy/partbuddy/issues/467)) ([e376495](https://github.com/PartBuddy/partbuddy/commit/e376495e19932376d296df8e4b272c844a3aaf4f))

## [0.3.3](https://github.com/PartBuddy/partbuddy/compare/v0.3.2...v0.3.3) (2026-11-16)


### Bug Fixes

* a new project gets no summary of the previous project's chat ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#465](https://github.com/PartBuddy/partbuddy/issues/465)) ([8b606ac](https://github.com/PartBuddy/partbuddy/commit/8b606ace428d3091b6dfe1d6d23d574adf339b06))

## [0.3.2](https://github.com/PartBuddy/partbuddy/compare/v0.3.1...v0.3.2) (2026-11-15)


### Features

* a model per step of the assistant's work ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#451](https://github.com/PartBuddy/partbuddy/issues/451)) ([7b3b9e8](https://github.com/PartBuddy/partbuddy/commit/7b3b9e893431688f680722c625bb72c838a50303))
* blocks placed by expressions follow the design's parameters ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#454](https://github.com/PartBuddy/partbuddy/issues/454)) ([3ca7c89](https://github.com/PartBuddy/partbuddy/commit/3ca7c8918240c9f9c62ecf349983b319ec018c9f))
* branded sign-in callback page for ChatGPT ([#448](https://github.com/PartBuddy/partbuddy/issues/448)) ([44d7fca](https://github.com/PartBuddy/partbuddy/commit/44d7fca0f111eb776fcc13a3d24873cf34754501))
* hand the chat over to a fresh conversation, warn near the plan's limit ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#455](https://github.com/PartBuddy/partbuddy/issues/455)) ([cda0e68](https://github.com/PartBuddy/partbuddy/commit/cda0e685b1cd11bd31894633d00f25ef273d655b))
* log the own loop's rounds, ask for batched calls ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#453](https://github.com/PartBuddy/partbuddy/issues/453)) ([9d4dff9](https://github.com/PartBuddy/partbuddy/commit/9d4dff908709a3d02ef2f44bb8a87090d0b1657b))
* **mechanism:** hinge and closure follow the design's parameters ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#460](https://github.com/PartBuddy/partbuddy/issues/460)) ([a0ff3fd](https://github.com/PartBuddy/partbuddy/commit/a0ff3fd1b49ad7eb00ff9ce95016524610ce8532))


### Bug Fixes

* a chatgpt turn that stops after its web search goes on ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#456](https://github.com/PartBuddy/partbuddy/issues/456)) ([b30ce73](https://github.com/PartBuddy/partbuddy/commit/b30ce73f8d4f8ae99ba1508e2a6f8e55a8ba5913))
* a test window shown on purpose paints instead of staying black ([#457](https://github.com/PartBuddy/partbuddy/issues/457)) ([257c1ed](https://github.com/PartBuddy/partbuddy/commit/257c1eded73a9783bbcb785ed065e6547462a1d7))
* claude code gets solidcraft's instructions and partbuddy's notes in its system prompt ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#459](https://github.com/PartBuddy/partbuddy/issues/459)) ([7c62a8a](https://github.com/PartBuddy/partbuddy/commit/7c62a8ac6be094a31f55feb6b64f761dbded4d70))
* **deps:** update ai to v7.0.165 and @ai-sdk/openai to v4.0.111 together ([#442](https://github.com/PartBuddy/partbuddy/issues/442)) ([8c5ed17](https://github.com/PartBuddy/partbuddy/commit/8c5ed17d5dcf61ce05a4d427da65a1e9d528766e))
* **deps:** update dependency clipper2-ts to v2.0.1-19 ([#426](https://github.com/PartBuddy/partbuddy/issues/426)) ([57e833b](https://github.com/PartBuddy/partbuddy/commit/57e833b8a06ecfd9fcb6e27d033f05d9ec274830))
* **deps:** update dependency i18next-icu to v2.7.0 ([#434](https://github.com/PartBuddy/partbuddy/issues/434)) ([3afff05](https://github.com/PartBuddy/partbuddy/commit/3afff055ae5b7a6bec76c94cc20b1bea0a60401c))
* **deps:** update dependency react-i18next to v17.1.13 ([#428](https://github.com/PartBuddy/partbuddy/issues/428)) ([c5012cb](https://github.com/PartBuddy/partbuddy/commit/c5012cb42f183c5a310fd248d748677b1ed1cb3a))
* **deps:** update dependency rehype-harden to v1.1.9 ([#429](https://github.com/PartBuddy/partbuddy/issues/429)) ([11e6162](https://github.com/PartBuddy/partbuddy/commit/11e6162b225561dfc70be30a424fe6ca1c3049e3))
* **deps:** update dependency three-mesh-bvh to v0.9.18 ([#430](https://github.com/PartBuddy/partbuddy/issues/430)) ([d0d5c5f](https://github.com/PartBuddy/partbuddy/commit/d0d5c5fc11f56fd26b5857d5bfee6aeea57d0e91))
* **deps:** update dependency xstate to v5.33.4 ([#431](https://github.com/PartBuddy/partbuddy/issues/431)) ([c602cfe](https://github.com/PartBuddy/partbuddy/commit/c602cfe445b3e927f7f277d4764af10eb5bba303))
* **deps:** update dependency zustand to v5.1.0 ([#435](https://github.com/PartBuddy/partbuddy/issues/435)) ([24518c2](https://github.com/PartBuddy/partbuddy/commit/24518c20ce1fcffd4ec11746d5dc34ff3c028df0))
* **deps:** update i18next to v27 and react-i18next to v18 together ([#441](https://github.com/PartBuddy/partbuddy/issues/441)) ([8bd11c4](https://github.com/PartBuddy/partbuddy/commit/8bd11c4fd3c0208969b6aa8a78db61220697f95e))
* **deps:** update shiki monorepo to v4.6.0 ([#436](https://github.com/PartBuddy/partbuddy/issues/436)) ([9ca310f](https://github.com/PartBuddy/partbuddy/commit/9ca310f09f288fe3e76c53cfdce7a965d2388bf6))
* **mechanism:** find the hinge line, keep its rooms under a closure, say what works ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#458](https://github.com/PartBuddy/partbuddy/issues/458)) ([9cce35f](https://github.com/PartBuddy/partbuddy/commit/9cce35f7b935234a4ccf8c8891050b91ddc1a9be))
* signing in again after signing out starts a fresh sign-in ([#445](https://github.com/PartBuddy/partbuddy/issues/445)) ([#447](https://github.com/PartBuddy/partbuddy/issues/447)) ([2a1ca6d](https://github.com/PartBuddy/partbuddy/commit/2a1ca6ddc1e26eb3a62b098cbe9de2b6e8664f9c))
* the policy knows run-together clearance names and "Spalt" ([#444](https://github.com/PartBuddy/partbuddy/issues/444)) ([9ae231d](https://github.com/PartBuddy/partbuddy/commit/9ae231dc4767f636383e69e47c30a33c163382e1))


### Performance

* claude code loads tools on demand, with partbuddy's own system prompt ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#452](https://github.com/PartBuddy/partbuddy/issues/452)) ([5926d2d](https://github.com/PartBuddy/partbuddy/commit/5926d2d06eacedbab5f0add30d2ef65cff8650ad))
* fewer lookup rounds and no model turn for simple commands ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#450](https://github.com/PartBuddy/partbuddy/issues/450)) ([caa76f8](https://github.com/PartBuddy/partbuddy/commit/caa76f8b52d03dd7b7941e0cce4c466a36c0b5cf))
* measure and cut the assistant's token use, first package ([#446](https://github.com/PartBuddy/partbuddy/issues/446)) ([#449](https://github.com/PartBuddy/partbuddy/issues/449)) ([511c23a](https://github.com/PartBuddy/partbuddy/commit/511c23a238c3ff89f89afce011b3ca004a539bb5))

## [0.3.1](https://github.com/PartBuddy/partbuddy/compare/v0.3.0...v0.3.1) (2026-11-14)


### Features

* design hints after each build (edges, radii, root corners, slopes, shell corners) ([#413](https://github.com/PartBuddy/partbuddy/issues/413)) ([8ce72c6](https://github.com/PartBuddy/partbuddy/commit/8ce72c6831131a9d6a64c8fe0e6fb3554dfb665c))
* **desktop:** a first macOS test build comes as a universal dmg from the installer workflow ([#361](https://github.com/PartBuddy/partbuddy/issues/361)) ([90448fc](https://github.com/PartBuddy/partbuddy/commit/90448fc89c88078a14c10e0cfbd3d6316803cb30))
* **desktop:** a gear's mate follows its driver in the view ([#317](https://github.com/PartBuddy/partbuddy/issues/317)) ([549bae2](https://github.com/PartBuddy/partbuddy/commit/549bae240958454a7b8d66afc02aaa9ebaef5e63))
* **desktop:** a hinge carries knuckles that start above the bed on webs at 45° ([#345](https://github.com/PartBuddy/partbuddy/issues/345)) ([6151cef](https://github.com/PartBuddy/partbuddy/commit/6151cef9254e833da7fed11ec34a460712b95bd0))
* **desktop:** a joint plays through its range from the moving-parts panel ([#309](https://github.com/PartBuddy/partbuddy/issues/309)) ([a283f80](https://github.com/PartBuddy/partbuddy/commit/a283f80d051aadef75d481809c38db03871b93d8))
* **desktop:** a lying hinge gets a roof over its bore and shorter knuckles ([#322](https://github.com/PartBuddy/partbuddy/issues/322)) ([f7d371e](https://github.com/PartBuddy/partbuddy/commit/f7d371e2a966429156b156c94dc2de82663df182))
* **desktop:** one click plays all joints of a design together ([#311](https://github.com/PartBuddy/partbuddy/issues/311)) ([3b73cfe](https://github.com/PartBuddy/partbuddy/commit/3b73cfeb5cce7813e65e9d2e0119b948fb588c68))
* **desktop:** the app needs SolidCraft 0.40.1 or newer ([#346](https://github.com/PartBuddy/partbuddy/issues/346)) ([901ccd1](https://github.com/PartBuddy/partbuddy/commit/901ccd19370550bb75b311669df094c0228ab33b))
* **desktop:** the assistant builds a lid's snap closure with one call ([#321](https://github.com/PartBuddy/partbuddy/issues/321)) ([9527354](https://github.com/PartBuddy/partbuddy/commit/9527354eae3fb911385da6c81ca4d963bc349061))
* **desktop:** the assistant builds function blocks and wall mountings from the tables ([#325](https://github.com/PartBuddy/partbuddy/issues/325)) ([1c347c1](https://github.com/PartBuddy/partbuddy/commit/1c347c1574f9e037806784402f73a01a74c821aa))
* **desktop:** the assistant clips two parts together with snap hooks and their windows ([#328](https://github.com/PartBuddy/partbuddy/issues/328)) ([a1e13cb](https://github.com/PartBuddy/partbuddy/commit/a1e13cbb94b89431ac932b11ac8b118f1964066c))
* **desktop:** the assistant cuts pockets for disc magnets from the standard ([#330](https://github.com/PartBuddy/partbuddy/issues/330)) ([315c5c1](https://github.com/PartBuddy/partbuddy/commit/315c5c1202fbdcab81841915c30c19aef2a84cee))
* **desktop:** the assistant holds a lid down with a snap latch outside the box ([#331](https://github.com/PartBuddy/partbuddy/issues/331)) ([18c6bcd](https://github.com/PartBuddy/partbuddy/commit/18c6bcdb31fc3fb965389dcbc989931271385bd5))
* **desktop:** the assistant looks up the standards of a kind of part before it designs one ([#332](https://github.com/PartBuddy/partbuddy/issues/332)) ([882fe8b](https://github.com/PartBuddy/partbuddy/commit/882fe8b459f841c0a936c026325320bc756ec103))
* **desktop:** the assistant makes a knob for a shaft with one call ([#327](https://github.com/PartBuddy/partbuddy/issues/327)) ([23f888a](https://github.com/PartBuddy/partbuddy/commit/23f888a8e03774670c0299b97e8c060002cdc4ee))
* **desktop:** the assistant makes a screw joint with one call ([#323](https://github.com/PartBuddy/partbuddy/issues/323)) ([ee9f763](https://github.com/PartBuddy/partbuddy/commit/ee9f76389667f6d2338ddc7a74f23ec256902af2))
* **desktop:** the assistant makes a screw lid for a round container ([#324](https://github.com/PartBuddy/partbuddy/issues/324)) ([0880418](https://github.com/PartBuddy/partbuddy/commit/08804186a8ca58d2d6718ba97a3723b20d8ac4ec))
* **desktop:** the assistant plugs two parts together with pegs or a dovetail ([#329](https://github.com/PartBuddy/partbuddy/issues/329)) ([b82c681](https://github.com/PartBuddy/partbuddy/commit/b82c681229b94a71879dbc53bebcb138f543caa6))
* **desktop:** the board standards name where the plugs of a Raspberry Pi 4 and 5 are ([#341](https://github.com/PartBuddy/partbuddy/issues/341)) ([c4e24b3](https://github.com/PartBuddy/partbuddy/commit/c4e24b3396f9021fd0226a0866158355c41b7ff1))
* **desktop:** the box template has a print-in-place hinge and a latch ([#318](https://github.com/PartBuddy/partbuddy/issues/318)) ([18a6cc8](https://github.com/PartBuddy/partbuddy/commit/18a6cc87574a00a37a033885e78a0961d9b2a880))
* **desktop:** the hinged box snaps shut on a lip, and a snap fit is no stop ([#320](https://github.com/PartBuddy/partbuddy/issues/320)) ([da58521](https://github.com/PartBuddy/partbuddy/commit/da58521f18a260532a58406c5d4fc4fa5f448213))
* **desktop:** the joints playing are saved as a video file ([#313](https://github.com/PartBuddy/partbuddy/issues/313)) ([f47ce57](https://github.com/PartBuddy/partbuddy/commit/f47ce57cc3058e0af33b7151caec649426e75c9c))
* **desktop:** the knob's bore gets a chamfered mouth, and the latch says how its arm prints ([#336](https://github.com/PartBuddy/partbuddy/issues/336)) ([7ed9033](https://github.com/PartBuddy/partbuddy/commit/7ed9033cde1fb2601210dac6f8bdaa8cdcc6db44))
* **desktop:** the playback of a joint stops where parts touch on its way ([#312](https://github.com/PartBuddy/partbuddy/issues/312)) ([4029b35](https://github.com/PartBuddy/partbuddy/commit/4029b35eec66777ab65cfd1fbf62683dac58be6a))
* **desktop:** the snap closure stands on a flat lid without a foot ([#340](https://github.com/PartBuddy/partbuddy/issues/340)) ([1c23a08](https://github.com/PartBuddy/partbuddy/commit/1c23a08f18d19bb6373d8c5b6658e589621a356a))
* **desktop:** the templates show joints, standard parts and a text parameter ([#319](https://github.com/PartBuddy/partbuddy/issues/319)) ([bd02008](https://github.com/PartBuddy/partbuddy/commit/bd02008621627fa158086e7a4548e93f9bf025a2))
* hint at holes under 2 mm and slots that print closed, each switchable (BC-24) ([#405](https://github.com/PartBuddy/partbuddy/issues/405)) ([35653de](https://github.com/PartBuddy/partbuddy/commit/35653decca71bef43382c4c2c8be717edc2f8af6))
* parameters in groups with plain labels, fewer of them, sidebar sections scroll alone ([#409](https://github.com/PartBuddy/partbuddy/issues/409)) ([ffc860e](https://github.com/PartBuddy/partbuddy/commit/ffc860edd3141349401f1259e425805aedb5cf85))
* ranked, shorter design rules from the makers' guides, contradictions resolved ([#412](https://github.com/PartBuddy/partbuddy/issues/412)) ([c159604](https://github.com/PartBuddy/partbuddy/commit/c159604ef5b852f33de22f4ea18b02ddfbf05060))
* the final review shows in the chat with its three views ([#415](https://github.com/PartBuddy/partbuddy/issues/415)) ([28551f6](https://github.com/PartBuddy/partbuddy/commit/28551f6af4f985c7dcc7c56aa449e48feddf294a))
* the function check names the main load and the side the part stands on ([#411](https://github.com/PartBuddy/partbuddy/issues/411)) ([201271d](https://github.com/PartBuddy/partbuddy/commit/201271d3a948b5a4eacdfb8f68959986fdf63d3c))
* the policy refuses ungrouped parameters and clearance parameters ([#414](https://github.com/PartBuddy/partbuddy/issues/414)) ([84ee875](https://github.com/PartBuddy/partbuddy/commit/84ee8755c74dedb4d2a542c3f6445c3cf327a9f7))


### Bug Fixes

* **agent:** give each route only the role text that holds for it (BC-21) ([#388](https://github.com/PartBuddy/partbuddy/issues/388)) ([bea1718](https://github.com/PartBuddy/partbuddy/commit/bea1718daf8d9eeb6d616cc258b01fb101d0b892))
* **agent:** plan, cancel and questions hold in code; rounds, compaction, no-check (BC-18) ([#380](https://github.com/PartBuddy/partbuddy/issues/380)) ([c150101](https://github.com/PartBuddy/partbuddy/commit/c150101a4b02a637fa2448ecda09c02f3a0c1c74))
* **agent:** policy works from allow lists and refuses what it cannot read (BC-09) ([#383](https://github.com/PartBuddy/partbuddy/issues/383)) ([5dbfd36](https://github.com/PartBuddy/partbuddy/commit/5dbfd3693ccddc640be9f9ccf757b08f7fc0cd8c))
* **agent:** raw SolidCraft commands checked or refused for the assistant (BC-13) ([#390](https://github.com/PartBuddy/partbuddy/issues/390)) ([435086a](https://github.com/PartBuddy/partbuddy/commit/435086a902845503f65d912c5fe3640e0e632614))
* **agent:** standard texts take their figures from the blocks and tables (BC-22) ([#394](https://github.com/PartBuddy/partbuddy/issues/394)) ([79d9a6b](https://github.com/PartBuddy/partbuddy/commit/79d9a6bc9dab8712d2b75a26fbcd3649b7d35cf3))
* blocks drill holes, threads and heads from PartBuddy's tables; text, boss, knob (BC-12) ([#387](https://github.com/PartBuddy/partbuddy/issues/387)) ([1a8ee7c](https://github.com/PartBuddy/partbuddy/commit/1a8ee7cf42b2021212d4f93b0b64331969d46557))
* blocks refuse sizes that do not print and measure the wall first (BC-03) ([#369](https://github.com/PartBuddy/partbuddy/issues/369)) ([823e0ae](https://github.com/PartBuddy/partbuddy/commit/823e0ae75a0fa80da8bf653a817f75c8fb5bb920))
* **desktop:** a block is built on the body it names or not at all ([#348](https://github.com/PartBuddy/partbuddy/issues/348)) ([34eaf4f](https://github.com/PartBuddy/partbuddy/commit/34eaf4f4efbca6837521b01bd7391d9c516ef5a5))
* **desktop:** a block refuses text without words, small printed threads and odd insert seats ([#355](https://github.com/PartBuddy/partbuddy/issues/355)) ([1534eb9](https://github.com/PartBuddy/partbuddy/commit/1534eb96d7a646db371ee6e2a5e36cf6dc7bfdc6))
* **desktop:** a check that runs beside a change no longer hides it from the view ([#359](https://github.com/PartBuddy/partbuddy/issues/359)) ([b20bfa2](https://github.com/PartBuddy/partbuddy/commit/b20bfa289494dc301c070fdb4cd3109854097924))
* **desktop:** a gap marked in nozzles stays at 0.3 mm on a fine nozzle ([#352](https://github.com/PartBuddy/partbuddy/issues/352)) ([ea9e933](https://github.com/PartBuddy/partbuddy/commit/ea9e933ff88423609dc27cbadbd7772628eab201))
* **desktop:** a new chat starts with opus at medium effort, not with the plan's frontier model ([#354](https://github.com/PartBuddy/partbuddy/issues/354)) ([2b8456a](https://github.com/PartBuddy/partbuddy/commit/2b8456ab3dfe4dc7b97e86a12a3d8784829f3e0b))
* **desktop:** fits read off the tolerance pieces hold for the nozzle they were printed with ([#349](https://github.com/PartBuddy/partbuddy/issues/349)) ([08a970e](https://github.com/PartBuddy/partbuddy/commit/08a970ea3e7c4902741b770c933a84b8a8a486fc))
* **desktop:** mechanisms print as their answers say, and a failed call leaves nothing behind ([#358](https://github.com/PartBuddy/partbuddy/issues/358)) ([3233e68](https://github.com/PartBuddy/partbuddy/commit/3233e68f37d82fe3688e01207de5204342b48a18))
* **desktop:** one take-back for blocks and mechanisms, honest when it fails ([#364](https://github.com/PartBuddy/partbuddy/issues/364)) ([2e09800](https://github.com/PartBuddy/partbuddy/commit/2e09800ee420ff9ed8b37353e90ffeeb5d8d3027))
* **desktop:** playing joints is for looking and changes nothing until a position is kept ([#314](https://github.com/PartBuddy/partbuddy/issues/314)) ([3f733e4](https://github.com/PartBuddy/partbuddy/commit/3f733e4a8f94d5f6ec6c2b0192a37e392a14273f))
* **desktop:** standard parts are told by SolidCraft's library and cannot be forged by a description ([#356](https://github.com/PartBuddy/partbuddy/issues/356)) ([1bb6ba9](https://github.com/PartBuddy/partbuddy/commit/1bb6ba9ae844f62c47dc4b1e1b247b8bef53ae03))
* **desktop:** the assistant is told to set the print face of a part that prints turned over ([#343](https://github.com/PartBuddy/partbuddy/issues/343)) ([6939fbf](https://github.com/PartBuddy/partbuddy/commit/6939fbfce95764871558eb0c8efda125c0c0b269))
* **desktop:** the assistant sees the print check of its changes, blocks measure before they cut ([#357](https://github.com/PartBuddy/partbuddy/issues/357)) ([32d95ae](https://github.com/PartBuddy/partbuddy/commit/32d95ae8bcdc9379d9d972f834ece611c796a0bf))
* **desktop:** the board standard names one pilot hole for a screw driven into plastic ([#351](https://github.com/PartBuddy/partbuddy/issues/351)) ([0532bd4](https://github.com/PartBuddy/partbuddy/commit/0532bd42d39296ee82f730784ad575dc5f8b34f0))
* **desktop:** the hinge says how deep its knuckles' rooms go into each wall and refuses a thin skin ([#344](https://github.com/PartBuddy/partbuddy/issues/344)) ([93d9ee3](https://github.com/PartBuddy/partbuddy/commit/93d9ee38c0d1809165f69b15ec7aa0facea912c1))
* **desktop:** the latch's hook lies on the bead without play ([#342](https://github.com/PartBuddy/partbuddy/issues/342)) ([efbabcc](https://github.com/PartBuddy/partbuddy/commit/efbabcc1993693f2188a97374460dfeabff3c438))
* **desktop:** the print check and the plate follow a print face the assistant sets ([#337](https://github.com/PartBuddy/partbuddy/issues/337)) ([cc013f1](https://github.com/PartBuddy/partbuddy/commit/cc013f128d4f11fd7fcf73999bce05f6cc2f9c7b))
* **desktop:** the seat of an M2.5 heat-set insert is 4 mm wide and a boss keeps the maker's wall ([#347](https://github.com/PartBuddy/partbuddy/issues/347)) ([c1839bd](https://github.com/PartBuddy/partbuddy/commit/c1839bdf6e0d5d2fafb2ad6607a60f011f7bc771))
* **desktop:** the sharing package no longer promises a print without supports ([#350](https://github.com/PartBuddy/partbuddy/issues/350)) ([b569ab8](https://github.com/PartBuddy/partbuddy/commit/b569ab8ad2a9d8711794742ef0b82985980c1de9))
* **desktop:** the standard hinge keeps two lines over the roof of its bore ([#339](https://github.com/PartBuddy/partbuddy/issues/339)) ([a14582a](https://github.com/PartBuddy/partbuddy/commit/a14582a73dd0dcfadfbf343eef7c7d260f37fa12))
* export lays parts on their print faces, hidden bodies and mesh units are said (BC-04) ([#379](https://github.com/PartBuddy/partbuddy/issues/379)) ([42bea25](https://github.com/PartBuddy/partbuddy/commit/42bea2572e54803c2fddaa98c1a097c6bbe1fd63))
* **geometry:** cut what stands in layers, so lips, aprons and stairs are reported ([#363](https://github.com/PartBuddy/partbuddy/issues/363)) ([928a54d](https://github.com/PartBuddy/partbuddy/commit/928a54d04009c673f3eb1f90d7a4055b4d4bac78))
* **geometry:** the print check is right about size, contact, walls, bridges and open bodies ([#353](https://github.com/PartBuddy/partbuddy/issues/353)) ([18820af](https://github.com/PartBuddy/partbuddy/commit/18820afec22be60e299c6e53de537b8e3521da2f))
* hinge measures its line and walls, fits every nozzle, refuses slants (BC-10) ([#382](https://github.com/PartBuddy/partbuddy/issues/382)) ([1deaf1a](https://github.com/PartBuddy/partbuddy/commit/1deaf1aa87eb3d5db727d9ec97b8270f02dbfc4d))
* hinged box template prints ready at its sizes and the closure tries the box (BC-01) ([#370](https://github.com/PartBuddy/partbuddy/issues/370)) ([f87f020](https://github.com/PartBuddy/partbuddy/commit/f87f02045d6c578ea321bfa7b46d2042a5ecd3a7))
* hole allowance by diameter, sourced catalogs, test pieces by the rules (BC-20) ([#392](https://github.com/PartBuddy/partbuddy/issues/392)) ([3342a5d](https://github.com/PartBuddy/partbuddy/commit/3342a5db305d2ebe8030ab636bc1286e5862f498))
* keep shaders across revisions, steady camera, joint and part-reference tests ([#393](https://github.com/PartBuddy/partbuddy/issues/393)) ([ea38992](https://github.com/PartBuddy/partbuddy/commit/ea389925b5e1a6ee785e7dea624e774d4dc5ffc9))
* latch and snap hooks measure their walls, latch root radius, true undercut (BC-11) ([#389](https://github.com/PartBuddy/partbuddy/issues/389)) ([cb59fa0](https://github.com/PartBuddy/partbuddy/commit/cb59fa04e1d2c4929587d8a6a7a771ebc12f7de6))
* logos held to their wall, taken back on failure, details to two lines (BC-23) ([#396](https://github.com/PartBuddy/partbuddy/issues/396)) ([61db080](https://github.com/PartBuddy/partbuddy/commit/61db0807d80307f01e75032372198c67f0459a36))
* mechanism takes back shared volume, sets print faces, checks the rail (BC-15) ([#395](https://github.com/PartBuddy/partbuddy/issues/395)) ([4e41c78](https://github.com/PartBuddy/partbuddy/commit/4e41c78c4c4e5b3e8f02632d32f3ddec0f547ec2))
* overhang asks to reshape, flat faces at their limit, lost print ([7cfe5ca](https://github.com/PartBuddy/partbuddy/commit/7cfe5ca07288ba74faf2d076952ef887b129d757))
* overhang said with its support, flat faces at their limit, lost print face said (BC-19) ([#391](https://github.com/PartBuddy/partbuddy/issues/391)) ([7cfe5ca](https://github.com/PartBuddy/partbuddy/commit/7cfe5ca07288ba74faf2d076952ef887b129d757))
* pegs print on their parting face, snap covers when whole, ask otherwise (BC-28) ([#402](https://github.com/PartBuddy/partbuddy/issues/402)) ([57fa4f8](https://github.com/PartBuddy/partbuddy/commit/57fa4f85e40259e853fa5d731d696703166eaca3))
* picking an answer in a question card no longer blanks the window ([#403](https://github.com/PartBuddy/partbuddy/issues/403)) ([c74d181](https://github.com/PartBuddy/partbuddy/commit/c74d1818de29dc3aab5a110ff75c75bb35f0eb70))
* print check light and export ask while clearance and joints are still measured (X-1) ([#367](https://github.com/PartBuddy/partbuddy/issues/367)) ([a6e52eb](https://github.com/PartBuddy/partbuddy/commit/a6e52eb37d4144d90601513e52e30b613d6f4f88))
* **print:** check, export and slice print-in-place hinges as one piece ([#366](https://github.com/PartBuddy/partbuddy/issues/366)) ([cd752c8](https://github.com/PartBuddy/partbuddy/commit/cd752c81624b51f9b09dac31603743a030931f4d))
* **print:** hold gaps to the nozzle's fits and run joints without limits (BC-06) ([#381](https://github.com/PartBuddy/partbuddy/issues/381)) ([29eead4](https://github.com/PartBuddy/partbuddy/commit/29eead442c8745b0e4f52827335adc36142867c0))
* **print:** report crossed bars, sub-line walls, fine ribs and tall thin parts (BC-02) ([#371](https://github.com/PartBuddy/partbuddy/issues/371)) ([bfd9a2f](https://github.com/PartBuddy/partbuddy/commit/bfd9a2f809618df330c66cde8469169fe84a2299))
* refuse SolidCraft commands PartBuddy has not checked, name the closest known (BC-26) ([#401](https://github.com/PartBuddy/partbuddy/issues/401)) ([35b64b2](https://github.com/PartBuddy/partbuddy/commit/35b64b2f75752a7e77d17f3aa46ebca6191e9382))
* rule texts take every number from the code and name its source (BC-05) ([#377](https://github.com/PartBuddy/partbuddy/issues/377)) ([65121cc](https://github.com/PartBuddy/partbuddy/commit/65121cc4c24c09d6638705adee193d1987df9bf0))
* say a rounded bed edge the overhang check lets pass, chamfer it instead (BC-27) ([#404](https://github.com/PartBuddy/partbuddy/issues/404)) ([882d6cc](https://github.com/PartBuddy/partbuddy/commit/882d6cc7c8e0f895a611d544001efa93ec36535f))
* screw lengths per size, lid measures its neck, pegs and wall holder (BC-07) ([#378](https://github.com/PartBuddy/partbuddy/issues/378)) ([c4b1ad0](https://github.com/PartBuddy/partbuddy/commit/c4b1ad0e4fb8e273b0e65edc053e90641db711db))
* selection actions follow the print rules, snap probe reports what passes (BC-08) ([#385](https://github.com/PartBuddy/partbuddy/issues/385)) ([0f8fcbb](https://github.com/PartBuddy/partbuddy/commit/0f8fcbb5cae7ba746a9d15a8269055bd489a2a51))
* snap the assistant's sizes like the print check, hold layer and fit order (BC-14) ([#386](https://github.com/PartBuddy/partbuddy/issues/386)) ([50c08ac](https://github.com/PartBuddy/partbuddy/commit/50c08ac62e64afc49541dc8e295d6fe25b1d5965))
* the closure's bead grows with the layer so the print check passes it (N-nach-8) ([#406](https://github.com/PartBuddy/partbuddy/issues/406)) ([cd197d6](https://github.com/PartBuddy/partbuddy/commit/cd197d60e7096bb74ad57a973651e69c374eaed5))
* the snap-fit pose of the light's joint runs is taken back, no mirror loop in the window ([#368](https://github.com/PartBuddy/partbuddy/issues/368)) ([b7f475e](https://github.com/PartBuddy/partbuddy/commit/b7f475e5e99232ee8e18847576d1751dd91c8fc8))
* the title bar names the SolidCraft version, the model revision moves to the tooltip ([#408](https://github.com/PartBuddy/partbuddy/issues/408)) ([3247108](https://github.com/PartBuddy/partbuddy/commit/32471083454f0cc3afb30215cee8bba8b4b083f3))
* through cuts stop at their wall, screw joints measure plastic, opened holes are found ([#365](https://github.com/PartBuddy/partbuddy/issues/365)) ([1993749](https://github.com/PartBuddy/partbuddy/commit/19937496e1921d5554468580985fdea4222b1f07))

## [0.3.0](https://github.com/PartBuddy/partbuddy/compare/v0.2.1...v0.3.0) (2026-11-10)


### Features

* **desktop:** joints move with a slider in the view ([#296](https://github.com/PartBuddy/partbuddy/issues/296)) ([21073ab](https://github.com/PartBuddy/partbuddy/commit/21073abe79158b99c10f53676bb784082b9d0106))
* **desktop:** the assistant builds a dovetail guide with one call ([#300](https://github.com/PartBuddy/partbuddy/issues/300)) ([3772bff](https://github.com/PartBuddy/partbuddy/commit/3772bff25723586bfe9db49cf8461fe0b8211f78))
* **desktop:** the assistant builds a print-in-place hinge with one call ([#299](https://github.com/PartBuddy/partbuddy/issues/299)) ([6a9cd0a](https://github.com/PartBuddy/partbuddy/commit/6a9cd0a482bbc2e2d83bb393873d9338f8b0da74))
* **desktop:** the parts of a joint follow its slider while it is dragged ([#301](https://github.com/PartBuddy/partbuddy/issues/301)) ([f61ee5f](https://github.com/PartBuddy/partbuddy/commit/f61ee5f4cdb9a5a15a56951ddd08394612b8a7c1))
* **desktop:** the ready-to-print check runs joints through their range ([#298](https://github.com/PartBuddy/partbuddy/issues/298)) ([a252a2e](https://github.com/PartBuddy/partbuddy/commit/a252a2e6ddddbf7f320c3060aab7f210a4e89420))


### Bug Fixes

* **desktop:** a joint away from as designed shows in the check at once ([#306](https://github.com/PartBuddy/partbuddy/issues/306)) ([0295778](https://github.com/PartBuddy/partbuddy/commit/029577840de8ca09596352353a14ede0d69b7cca))
* **desktop:** a mechanism out of reach of its bodies is taken back ([#302](https://github.com/PartBuddy/partbuddy/issues/302)) ([48fee2e](https://github.com/PartBuddy/partbuddy/commit/48fee2e2d7e7b17f7929ada7e7bc2be73a5e4f6c))
* **desktop:** sketched blocks stay in a part when its joint moves ([#304](https://github.com/PartBuddy/partbuddy/issues/304)) ([0fed294](https://github.com/PartBuddy/partbuddy/commit/0fed2944498591f6f59616413e858c4a05342390))
* **desktop:** the outer knuckles of a hinge stand clear of a wider body ([#307](https://github.com/PartBuddy/partbuddy/issues/307)) ([8ab1d19](https://github.com/PartBuddy/partbuddy/commit/8ab1d192d170d064175dc13dff998c2e1c6f573c))
* **desktop:** what is built onto a part that moves is built in its component ([#303](https://github.com/PartBuddy/partbuddy/issues/303)) ([d7c4130](https://github.com/PartBuddy/partbuddy/commit/d7c41304da3f57bae0a41c37e3e179035afef5d2))

## [0.2.1](https://github.com/PartBuddy/partbuddy/compare/v0.2.0...v0.2.1) (2026-11-10)


### Features

* **desktop:** send while the assistant works – the message waits, or goes now ([#281](https://github.com/PartBuddy/partbuddy/issues/281)) ([8b3c9aa](https://github.com/PartBuddy/partbuddy/commit/8b3c9aa84f1afb17015b194cb2c5401aa44b8591))
* **desktop:** several photos per message; the window never scrolls ([#280](https://github.com/PartBuddy/partbuddy/issues/280)) ([c5adea9](https://github.com/PartBuddy/partbuddy/commit/c5adea9e66bdbd8aea819f25a15c567d85ae5ba3))


### Bug Fixes

* **desktop:** 3D view and dock audit findings – errors in words, room, one editor ([#263](https://github.com/PartBuddy/partbuddy/issues/263)) ([fbea25b](https://github.com/PartBuddy/partbuddy/commit/fbea25b03fbb07459ded60e3ed8c0d221437a6d3))
* **desktop:** a failed geometry check is not called a wall thickness problem ([#283](https://github.com/PartBuddy/partbuddy/issues/283)) ([db7bd84](https://github.com/PartBuddy/partbuddy/commit/db7bd847016651dd6585cc0b5e2d732334ba15a7))
* **desktop:** a note on an edge beside a fillet is kept; several photos are counted ([#293](https://github.com/PartBuddy/partbuddy/issues/293)) ([ca27d7c](https://github.com/PartBuddy/partbuddy/commit/ca27d7c8043b0694567ee3183918f98bfcfe1c8c))
* **desktop:** a renewed Claude sign-in is kept, its process leaves on its own ([#294](https://github.com/PartBuddy/partbuddy/issues/294)) ([62da7c5](https://github.com/PartBuddy/partbuddy/commit/62da7c547359d7c90fe8c3dd67f287ceea04efe6))
* **desktop:** a sharing package takes its four pictures side by side; rollback bar in its gap ([#289](https://github.com/PartBuddy/partbuddy/issues/289)) ([bdc8d15](https://github.com/PartBuddy/partbuddy/commit/bdc8d15a9435b100138ae5a3e3af383670478fe0))
* **desktop:** a template tile says it is building, the others wait ([#278](https://github.com/PartBuddy/partbuddy/issues/278)) ([80f1881](https://github.com/PartBuddy/partbuddy/commit/80f18817e0439b2de1b6e98a36c25f92feda726c))
* **desktop:** a text cut into a face finds its face again; the release version is checked ([#255](https://github.com/PartBuddy/partbuddy/issues/255)) ([688cdd2](https://github.com/PartBuddy/partbuddy/commit/688cdd26216479fcbc9f65a6e3012d939a3898ac))
* **desktop:** an inlaid colour logo joins each fill first, then cuts its pocket a fill at a time ([#285](https://github.com/PartBuddy/partbuddy/issues/285)) ([4f5e6a8](https://github.com/PartBuddy/partbuddy/commit/4f5e6a83cbc1a7af4e9ff5b21ea9b3e635fee40a))
* **desktop:** assistant audit findings – menus, cards, attachments, log ([#264](https://github.com/PartBuddy/partbuddy/issues/264)) ([32003b0](https://github.com/PartBuddy/partbuddy/commit/32003b0c1a831c3db4f8d1a151151c2ca046859e))
* **desktop:** audit remainders – draggable structure panel, isolate, sort direction, restart hint ([#271](https://github.com/PartBuddy/partbuddy/issues/271)) ([8627817](https://github.com/PartBuddy/partbuddy/commit/8627817a9a42a0863390235b5c638d24630094c0))
* **desktop:** audit remainders – refused parameter value, printer name, German feature names ([#272](https://github.com/PartBuddy/partbuddy/issues/272)) ([2baad1c](https://github.com/PartBuddy/partbuddy/commit/2baad1c4f11ad77c385b47707d0f3aa281fbcdea))
* **desktop:** chat rounds 30 px apart, answer actions inside the answer ([#279](https://github.com/PartBuddy/partbuddy/issues/279)) ([7a7e9a6](https://github.com/PartBuddy/partbuddy/commit/7a7e9a683183cadf539a049fdb7ede2ad831590a))
* **desktop:** cross-cutting audit findings – shortcuts, strings, numbers, contrast, toasts ([#262](https://github.com/PartBuddy/partbuddy/issues/262)) ([cc27644](https://github.com/PartBuddy/partbuddy/commit/cc276447da9d160563341433b455067b967e2328))
* **desktop:** curves of an SVG with a control point on their end get a tangent ([#284](https://github.com/PartBuddy/partbuddy/issues/284)) ([ab8c6dd](https://github.com/PartBuddy/partbuddy/commit/ab8c6dda881b0ff99880c24f535967e4b465c1ff))
* **desktop:** errors of the interface land in the log, a crash shows a message instead of white ([#260](https://github.com/PartBuddy/partbuddy/issues/260)) ([89f6fb0](https://github.com/PartBuddy/partbuddy/commit/89f6fb04c9b20e3dd5da2cf4387b063c74780ea8))
* **desktop:** hover and selection colours fade over 120 ms ([#275](https://github.com/PartBuddy/partbuddy/issues/275)) ([bffb4cc](https://github.com/PartBuddy/partbuddy/commit/bffb4ccd7769b030fcdaee621556133e998a6309))
* **desktop:** motion audit findings – what appeared hard now fades in; phase 2 status ([#270](https://github.com/PartBuddy/partbuddy/issues/270)) ([35fae37](https://github.com/PartBuddy/partbuddy/commit/35fae37afe58ac54aa79dee85a0c24aed26751c7))
* **desktop:** one card per web search, readable link titles; a real research picture ([#288](https://github.com/PartBuddy/partbuddy/issues/288)) ([72955b6](https://github.com/PartBuddy/partbuddy/commit/72955b6b84bfb395370c02cfb7aa9aa9b7dfd77c))
* **desktop:** reset printers and materials to the starting profiles ([#276](https://github.com/PartBuddy/partbuddy/issues/276)) ([1ea9e0b](https://github.com/PartBuddy/partbuddy/commit/1ea9e0ba2cf90ee71bbe2bc71480bbdcff3c38a1))
* **desktop:** selection look – light face tint, outlined tree body, others step back in assembly ([#274](https://github.com/PartBuddy/partbuddy/issues/274)) ([366faeb](https://github.com/PartBuddy/partbuddy/commit/366faebba431847585a40e536903d04607929954))
* **desktop:** settings and print audit findings – words, search, segments, paths ([#266](https://github.com/PartBuddy/partbuddy/issues/266)) ([f66d37f](https://github.com/PartBuddy/partbuddy/commit/f66d37fc8bde5f6937360432040d2f32c9b5f9cf))
* **desktop:** settings save model – print profiles apply at once, tolerance steps in place ([#273](https://github.com/PartBuddy/partbuddy/issues/273)) ([18c082b](https://github.com/PartBuddy/partbuddy/commit/18c082b5888757f464bb7f301788d5ee3ac5b3e5))
* **desktop:** start page and first start audit findings – offline way forward, order, search ([#265](https://github.com/PartBuddy/partbuddy/issues/265)) ([23d3a7c](https://github.com/PartBuddy/partbuddy/commit/23d3a7ccc6e863e1396d921a112490857013e9a4))
* **desktop:** structure, timeline and notes audit findings – meanings, menu, wish field ([#267](https://github.com/PartBuddy/partbuddy/issues/267)) ([e25638c](https://github.com/PartBuddy/partbuddy/commit/e25638c9483a025545cee3d25188d84e1ff02f11))
* **desktop:** the depth arrow of a logo has its name again ([#282](https://github.com/PartBuddy/partbuddy/issues/282)) ([4fc3f05](https://github.com/PartBuddy/partbuddy/commit/4fc3f052c83b521ecd7b74b8f04d5c7c0d6fd0b2))
* **desktop:** title bar, menus and versions audit findings – rename check, versions, export icons ([#268](https://github.com/PartBuddy/partbuddy/issues/268)) ([151ca3b](https://github.com/PartBuddy/partbuddy/commit/151ca3bba53f6698e44370ce9526bec7cb70bae1))
* **site:** take the website pictures with SolidCraft 0.40.0-rc.3 and keep the app's log ([#258](https://github.com/PartBuddy/partbuddy/issues/258)) ([55f6e0d](https://github.com/PartBuddy/partbuddy/commit/55f6e0d363d993617d71f7f58aea5cb7bb8b5904))


### Performance

* **desktop:** switch projects in the running SolidCraft instead of restarting it ([#277](https://github.com/PartBuddy/partbuddy/issues/277)) ([909e8b0](https://github.com/PartBuddy/partbuddy/commit/909e8b091aa237d015723580f1053d40d8139fc8))

## [0.2.0](https://github.com/PartBuddy/partbuddy/compare/v0.1.0...v0.2.0) (2026-11-09)


### Features

* **desktop:** a built text is changed afterwards like a logo, and logos and texts get a size arrow ([#246](https://github.com/PartBuddy/partbuddy/issues/246)) ([5dd17bf](https://github.com/PartBuddy/partbuddy/commit/5dd17bf651c5e6bfba7feba62c6d31c314267af0))
* **desktop:** a click on a logo picks the whole logo; panels above the view's arrows ([#233](https://github.com/PartBuddy/partbuddy/issues/233)) ([9ccbc44](https://github.com/PartBuddy/partbuddy/commit/9ccbc44b6ea76b59f2846de7e5f33649b4f32dba))
* **desktop:** a hole is placed on its face before it is drilled, like a block ([#250](https://github.com/PartBuddy/partbuddy/issues/250)) ([089d236](https://github.com/PartBuddy/partbuddy/commit/089d236d0bf55f0c304a27927d66f4bd9b9c35bf))
* **desktop:** a row of holes from the dock: count and spacing across and up ([#239](https://github.com/PartBuddy/partbuddy/issues/239)) ([b3d7217](https://github.com/PartBuddy/partbuddy/commit/b3d72179c61c7d62c5ebce95c769b387c4e73103))
* **desktop:** a way back from the dock's forms: Cancel, Apply and Esc ([#237](https://github.com/PartBuddy/partbuddy/issues/237)) ([0ae15e8](https://github.com/PartBuddy/partbuddy/commit/0ae15e8d60ca47b257094f8015f7e2aad36a2fbe))
* **desktop:** add six printers to the catalog, test version on SolidCraft rc.3 ([#195](https://github.com/PartBuddy/partbuddy/issues/195)) ([65dc224](https://github.com/PartBuddy/partbuddy/commit/65dc224ca59fc9411cd2fb4cef9dfba236917cdf))
* **desktop:** an SVG as a part of its own, with chosen fills, as a movable logo ([#234](https://github.com/PartBuddy/partbuddy/issues/234)) ([1f311ab](https://github.com/PartBuddy/partbuddy/commit/1f311ab5daff01a62ae7b4e0d4d81b60da1fd5ea))
* **desktop:** build an SVG logo a body per colour for multi-colour prints ([#201](https://github.com/PartBuddy/partbuddy/issues/201)) ([7909341](https://github.com/PartBuddy/partbuddy/commit/790934134df83ffc4c824f01b893463832140346))
* **desktop:** build SVG strokes as outlines, so line icons work ([#229](https://github.com/PartBuddy/partbuddy/issues/229)) ([4836ada](https://github.com/PartBuddy/partbuddy/commit/4836ada3d9f9b87e5a60a294fde766d661992a52))
* **desktop:** detailed templates and showcase models for the website pictures ([#194](https://github.com/PartBuddy/partbuddy/issues/194)) ([5fe3fc4](https://github.com/PartBuddy/partbuddy/commit/5fe3fc49cc360b56a2c78ac8c1c28b6dfd1dba85))
* **desktop:** dimension field for the distance of two parallel faces ([#197](https://github.com/PartBuddy/partbuddy/issues/197)) ([697b18d](https://github.com/PartBuddy/partbuddy/commit/697b18d1932f1464da089fc2c7f9d7def264562f))
* **desktop:** drag arrow on the part for the dimension field ([#199](https://github.com/PartBuddy/partbuddy/issues/199)) ([e8421b1](https://github.com/PartBuddy/partbuddy/commit/e8421b12e6933c4ae80aa4c3a6a61719ee9c406c))
* **desktop:** leave out a white sheet or a frame around an SVG drawing ([#235](https://github.com/PartBuddy/partbuddy/issues/235)) ([d2bde12](https://github.com/PartBuddy/partbuddy/commit/d2bde123c3c37ed6dc4f2e2e35fa2b9addad56d5))
* **desktop:** merge SVG colours that look the same, and down to the filaments ([#230](https://github.com/PartBuddy/partbuddy/issues/230)) ([60d1afe](https://github.com/PartBuddy/partbuddy/commit/60d1afe63595e4960c849e5e6a48136efdd013b9))
* **desktop:** move a placed logo exactly and centre it on its face ([#202](https://github.com/PartBuddy/partbuddy/issues/202)) ([adf17cf](https://github.com/PartBuddy/partbuddy/commit/adf17cf8de5ad850d1b82dd507deb4171484b31e))
* **desktop:** move a placed logo on the part with fields, arrows and centre buttons ([#206](https://github.com/PartBuddy/partbuddy/issues/206)) ([d47d7af](https://github.com/PartBuddy/partbuddy/commit/d47d7af238250f8316ce28958291649f345a7530))
* **desktop:** one field in the dock for what should happen here: do it now or keep as a note ([#240](https://github.com/PartBuddy/partbuddy/issues/240)) ([c65d6f6](https://github.com/PartBuddy/partbuddy/commit/c65d6f69735bdbdfde3c6d7fa1716a15e224b636))
* **desktop:** pick the parameter when several drive a dimension ([#198](https://github.com/PartBuddy/partbuddy/issues/198)) ([97fdd38](https://github.com/PartBuddy/partbuddy/commit/97fdd38174ef409449f30a2fec244317fdeef10d))
* **desktop:** place a block before building it, like a logo ([#238](https://github.com/PartBuddy/partbuddy/issues/238)) ([f2a48b6](https://github.com/PartBuddy/partbuddy/commit/f2a48b6e76b1f81e2ad9741686eafdee4a053b4c))
* **desktop:** place an attached SVG as a logo with its own tool ([#205](https://github.com/PartBuddy/partbuddy/issues/205)) ([a2c7139](https://github.com/PartBuddy/partbuddy/commit/a2c713915dd9ed3bbb3256b41a9fc711ba4f9bed))
* **desktop:** read SVG drawings in the chat exactly and safely ([#200](https://github.com/PartBuddy/partbuddy/issues/200)) ([231eadc](https://github.com/PartBuddy/partbuddy/commit/231eadc327ad27d380d032f10ffb1cc2d9a45ac0))
* **desktop:** resize a placed logo about its middle ([#228](https://github.com/PartBuddy/partbuddy/issues/228)) ([37ca06e](https://github.com/PartBuddy/partbuddy/commit/37ca06e811b6f030a0d3702da4a9fd03bf4e6c84))
* **desktop:** set a logo's depth on the part and centre a new one on its face ([#207](https://github.com/PartBuddy/partbuddy/issues/207)) ([559a231](https://github.com/PartBuddy/partbuddy/commit/559a23122fd9154aae75a813f8feb73ed548dcea))
* **desktop:** step the dimension field with the arrow keys ([#196](https://github.com/PartBuddy/partbuddy/issues/196)) ([c617843](https://github.com/PartBuddy/partbuddy/commit/c61784311353fac504933c6642d35ec0b20f5a40))
* **desktop:** text in any installed font, and a preview with sharp edges ([#245](https://github.com/PartBuddy/partbuddy/issues/245)) ([f5c0231](https://github.com/PartBuddy/partbuddy/commit/f5c023108fce476e352bfa67b9a8a424cc2b0bf9))
* **desktop:** the dock explains its buttons and itself once ([#242](https://github.com/PartBuddy/partbuddy/issues/242)) ([eb3ba49](https://github.com/PartBuddy/partbuddy/commit/eb3ba496c720f30dbb74b7864ec1d99936a32d79))
* **desktop:** the dock's head tells a flat face by its size, not as a plane with an area ([#241](https://github.com/PartBuddy/partbuddy/issues/241)) ([2346563](https://github.com/PartBuddy/partbuddy/commit/23465635cdde1318463c648fd1fa270a61569ee4))
* **desktop:** the font is a field to type into over a list in each font's face, and the dock folds ([#247](https://github.com/PartBuddy/partbuddy/issues/247)) ([f78a39a](https://github.com/PartBuddy/partbuddy/commit/f78a39aa784212ed1f9d000ef73f698dc4f739b2))
* **desktop:** the selection dock groups its actions, with tiles for the usual blocks ([#236](https://github.com/PartBuddy/partbuddy/issues/236)) ([a48b56d](https://github.com/PartBuddy/partbuddy/commit/a48b56d3f075a1532fa8bcc7cd3523c01de18bb2))
* **desktop:** turn a placed logo about its middle ([#226](https://github.com/PartBuddy/partbuddy/issues/226)) ([a8b3309](https://github.com/PartBuddy/partbuddy/commit/a8b33094d37ab70d07e5938b952139a2f437ff60))
* **desktop:** warn about SVG details narrower than the nozzle ([#227](https://github.com/PartBuddy/partbuddy/issues/227)) ([744e427](https://github.com/PartBuddy/partbuddy/commit/744e427efeb608784ce99ad72614b30cf3f7af4d))


### Bug Fixes

* **deps:** update 3d viewer ([#216](https://github.com/PartBuddy/partbuddy/issues/216)) ([c87ab24](https://github.com/PartBuddy/partbuddy/commit/c87ab24229abf4ad34f676e494e14fc29135ce07))
* **deps:** update ai and @ai-sdk/openai together ([#220](https://github.com/PartBuddy/partbuddy/issues/220)) ([250ee36](https://github.com/PartBuddy/partbuddy/commit/250ee36af4a4f73ce3899b78628f180e53487527))
* **deps:** update dependency dockview-react to v8.8.3 ([#217](https://github.com/PartBuddy/partbuddy/issues/217)) ([a85de6a](https://github.com/PartBuddy/partbuddy/commit/a85de6add15a755502ad623ccaef1a4cc6956f49))
* **deps:** update dependency i18next to v26.6.0 ([#218](https://github.com/PartBuddy/partbuddy/issues/218)) ([cbb12bb](https://github.com/PartBuddy/partbuddy/commit/cbb12bb7eeab36354302d7f4782a4f27b1e7f277))
* **deps:** update dependency jose to v6.2.14 ([#213](https://github.com/PartBuddy/partbuddy/issues/213)) ([5d5d1c9](https://github.com/PartBuddy/partbuddy/commit/5d5d1c9497267102981094a280246de4d29ff351))
* **deps:** update dependency jose to v6.2.15 ([#222](https://github.com/PartBuddy/partbuddy/issues/222)) ([261e3c2](https://github.com/PartBuddy/partbuddy/commit/261e3c295e8ca90d8d23174d9f7d17d1aeb1bd65))
* **deps:** update dependency react-i18next to v17.1.10 ([#214](https://github.com/PartBuddy/partbuddy/issues/214)) ([4f99029](https://github.com/PartBuddy/partbuddy/commit/4f990292797b5ef6640397228e83c2ba05207b4f))
* **deps:** update dependency react-i18next to v17.1.11 ([#223](https://github.com/PartBuddy/partbuddy/issues/223)) ([ceda8d4](https://github.com/PartBuddy/partbuddy/commit/ceda8d4b5eea3ffee4bcac17471c63568d761297))
* **desktop:** a small font list, and no bold for a font without a bold face ([#248](https://github.com/PartBuddy/partbuddy/issues/248)) ([c29a47b](https://github.com/PartBuddy/partbuddy/commit/c29a47bc5d2c024d4147419a473df9aa061f4f2d))
* **desktop:** bold text in its bold face's full name, and a plain chevron in the font field ([#249](https://github.com/PartBuddy/partbuddy/issues/249)) ([4131c30](https://github.com/PartBuddy/partbuddy/commit/4131c30623c5b73c00ac4d6d75263395a3ad465f))
* **desktop:** bold text tried once per font, the family with bold or its bold face's full name ([#251](https://github.com/PartBuddy/partbuddy/issues/251)) ([8db2374](https://github.com/PartBuddy/partbuddy/commit/8db23745e55299447e2c63c77663139802d66ccf))
* **desktop:** drag arrows follow the mouse, and the ghost keeps up while dragging ([#244](https://github.com/PartBuddy/partbuddy/issues/244)) ([08cb889](https://github.com/PartBuddy/partbuddy/commit/08cb889bd87c84f5e24835f5212d5ae02667fea3))
* **desktop:** keep an SVG shape that another one touches at its edge's middle ([#231](https://github.com/PartBuddy/partbuddy/issues/231)) ([1a29713](https://github.com/PartBuddy/partbuddy/commit/1a29713c70e6c519d03510ad190dfa4465f64913))
* **desktop:** mirror again when the design changes while a mirror reads it ([#224](https://github.com/PartBuddy/partbuddy/issues/224)) ([2b0e04b](https://github.com/PartBuddy/partbuddy/commit/2b0e04bf99f158ebc040a28a0f58368600848f2c))
* **desktop:** only PartBuddy's own logos get the logo controls, folded ([#232](https://github.com/PartBuddy/partbuddy/issues/232)) ([6979566](https://github.com/PartBuddy/partbuddy/commit/6979566b236b122d49d660776c464ba710984560))

## 0.1.0 (2026-11-08)

### Features

* **brand:** add the PartBuddy brand identity ([#5](https://github.com/PartBuddy/partbuddy/issues/5)) ([cf0e425](https://github.com/PartBuddy/partbuddy/commit/cf0e42548fc7deb92489a887f8f6e849b7ec8214))
* **design-tokens:** add design tokens with WCAG contrast test ([29d74bb](https://github.com/PartBuddy/partbuddy/commit/29d74bb48349a91add0f5f918638eacc7c6e4c04))
* **design-tokens:** add weight, tracking, motion and layout tokens ([a164419](https://github.com/PartBuddy/partbuddy/commit/a164419dd1f21c6880e08dfd0673fdf30abb87a6))
* **design-tokens:** state, motion and focus tokens; UI inventory ([#171](https://github.com/PartBuddy/partbuddy/issues/171)) ([0e8649d](https://github.com/PartBuddy/partbuddy/commit/0e8649d44f760282f0e970305b6d4bf37cff73f0))
* **desktop:** a project as one .partbuddy file to export and import ([#160](https://github.com/PartBuddy/partbuddy/issues/160)) ([69620a6](https://github.com/PartBuddy/partbuddy/commit/69620a68ea271867c9b31204c477249091007866))
* **desktop:** actions, multiple selection and measuring at the selection (M1b-2) ([#35](https://github.com/PartBuddy/partbuddy/issues/35)) ([4d4cee3](https://github.com/PartBuddy/partbuddy/commit/4d4cee353ea45602f293e54fa8f0f4b4c418f002))
* **desktop:** add materials from a catalog of 17 material types ([#184](https://github.com/PartBuddy/partbuddy/issues/184)) ([f7c183b](https://github.com/PartBuddy/partbuddy/commit/f7c183b8fa1df37a432e541e3abecca268e13a6c))
* **desktop:** add printers from a catalog of 70 makers' data sheets ([#182](https://github.com/PartBuddy/partbuddy/issues/182)) ([2393fe7](https://github.com/PartBuddy/partbuddy/commit/2393fe7546b12d21fe918ee0947b3aaa6e108aca))
* **desktop:** add the Bambu Lab H3C to the printer catalog ([#183](https://github.com/PartBuddy/partbuddy/issues/183)) ([8a7e508](https://github.com/PartBuddy/partbuddy/commit/8a7e508487678a8160f8d4eb5a86970ee9fca420))
* **desktop:** add the Electron app with SolidCraft supervisor and mirrored 3D view ([#15](https://github.com/PartBuddy/partbuddy/issues/15)) ([809e110](https://github.com/PartBuddy/partbuddy/commit/809e1107e0ba5c66f40b7e9b22667baef2b16822))
* **desktop:** ask in rounds of up to four questions with a recommendation ([#124](https://github.com/PartBuddy/partbuddy/issues/124)) ([adb8c71](https://github.com/PartBuddy/partbuddy/commit/adb8c710379684801ed2c1028c4a5faf581eb400))
* **desktop:** assistant chat polish – Markdown with Shiki, work folds, motion, scrolling, composer, performance, states ([#151](https://github.com/PartBuddy/partbuddy/issues/151)) ([6a07faf](https://github.com/PartBuddy/partbuddy/commit/6a07fafd1368c0f038110f69447d5508501d124d))
* **desktop:** assistant designs refined, print-fitted models by default ([#168](https://github.com/PartBuddy/partbuddy/issues/168)) ([483b6ca](https://github.com/PartBuddy/partbuddy/commit/483b6ca35defe32e17793542dbd38c224a119b5b))
* **desktop:** assistant route as a chip beside the composer ([#48](https://github.com/PartBuddy/partbuddy/issues/48)) ([136c664](https://github.com/PartBuddy/partbuddy/commit/136c664e713b1fe269c38c5d8570a1265504ea24))
* **desktop:** CAD viewport, plate view and animated assembly ([#155](https://github.com/PartBuddy/partbuddy/issues/155)) ([7cb3af9](https://github.com/PartBuddy/partbuddy/commit/7cb3af9465db9ac87987011cd4610346b31819b9))
* **desktop:** calm 3D view look and technical dimension lines ([#63](https://github.com/PartBuddy/partbuddy/issues/63)) ([73fb917](https://github.com/PartBuddy/partbuddy/commit/73fb9178678c28467045971ea7b640774e797e89))
* **desktop:** checkbox, radio, switch, segments, selects and sliders with every state ([#174](https://github.com/PartBuddy/partbuddy/issues/174)) ([9dc445b](https://github.com/PartBuddy/partbuddy/commit/9dc445ba6baff0f0b90dbaa09a041be58b643fea))
* **desktop:** choose model and effort at the assistant chip (B1) ([#88](https://github.com/PartBuddy/partbuddy/issues/88)) ([8f90683](https://github.com/PartBuddy/partbuddy/commit/8f906834d887d23e5fc735f637d9621ad84dbaec))
* **desktop:** choose the SolidCraft program and check its version (R0) ([#85](https://github.com/PartBuddy/partbuddy/issues/85)) ([de49dff](https://github.com/PartBuddy/partbuddy/commit/de49dff923cc11452933391316a9f214659dc462))
* **desktop:** clearance between parts in the print light (F2) ([#104](https://github.com/PartBuddy/partbuddy/issues/104)) ([09e82b7](https://github.com/PartBuddy/partbuddy/commit/09e82b7b8f0f25faebec80a4e449b834fb2e3b4c))
* **desktop:** colour theme setting ([#52](https://github.com/PartBuddy/partbuddy/issues/52)) ([5490d43](https://github.com/PartBuddy/partbuddy/commit/5490d43128a8555fc5bf6a8d10a2d29b4c469179))
* **desktop:** compact timeline with a draggable rollback bar ([#66](https://github.com/PartBuddy/partbuddy/issues/66)) ([3154732](https://github.com/PartBuddy/partbuddy/commit/3154732c2c362a90cba3ba4e2db426b98ac0deb9))
* **desktop:** design a new part concept first, then ask about its use ([#126](https://github.com/PartBuddy/partbuddy/issues/126)) ([f750a4c](https://github.com/PartBuddy/partbuddy/commit/f750a4c525a31a9a209d5a983028b450255ad32e))
* **desktop:** design without support from the print profile (M7f) ([#80](https://github.com/PartBuddy/partbuddy/issues/80)) ([4542e46](https://github.com/PartBuddy/partbuddy/commit/4542e4687a829c70ed8108dcf55da15c6c3b70c9))
* **desktop:** dimension field at the selection with a ghost preview (M1b) ([#34](https://github.com/PartBuddy/partbuddy/issues/34)) ([852be57](https://github.com/PartBuddy/partbuddy/commit/852be57c19dce162f24538db6071c71c9587e0d7))
* **desktop:** dimensions in the view, changed through their labels (M2b-3) ([#42](https://github.com/PartBuddy/partbuddy/issues/42)) ([243d5f6](https://github.com/PartBuddy/partbuddy/commit/243d5f6a2d1e91480ba1738ffbdc4f623c265a40))
* **desktop:** display modes and a section through the design ([#59](https://github.com/PartBuddy/partbuddy/issues/59)) ([f042022](https://github.com/PartBuddy/partbuddy/commit/f042022b6bed11c997d22c2d8370ff72c063f961))
* **desktop:** dock the selection panel at the bottom of the view ([#65](https://github.com/PartBuddy/partbuddy/issues/65)) ([c322ab8](https://github.com/PartBuddy/partbuddy/commit/c322ab862cf4f2f19e45122da773c5f36a7afc5d))
* **desktop:** exploded view for prints of several parts (F7) ([#111](https://github.com/PartBuddy/partbuddy/issues/111)) ([57e2d57](https://github.com/PartBuddy/partbuddy/commit/57e2d57c6c203dc71d1b756919b1b61218a2cf42))
* **desktop:** favourites and tags on the start page ([#162](https://github.com/PartBuddy/partbuddy/issues/162)) ([0050f0d](https://github.com/PartBuddy/partbuddy/commit/0050f0dc5a1e03f1e9eb62c51c2dfe046c11915a))
* **desktop:** find LM Studio, llama.cpp and vLLM as local model servers (F8) ([#116](https://github.com/PartBuddy/partbuddy/issues/116)) ([7b012ef](https://github.com/PartBuddy/partbuddy/commit/7b012efc09049275a1a43b20cbbe50a0a749c544))
* **desktop:** find Strata as a local model server (F8) ([#115](https://github.com/PartBuddy/partbuddy/issues/115)) ([817703e](https://github.com/PartBuddy/partbuddy/commit/817703e075a9080e94b0db9872f5d31fc81a88a0))
* **desktop:** first-start setup for SolidCraft, assistant, printer and project folder (B9) ([#98](https://github.com/PartBuddy/partbuddy/issues/98)) ([a4cdbfb](https://github.com/PartBuddy/partbuddy/commit/a4cdbfb13fec4ac30540b83cdf9d3b9de7102738))
* **desktop:** fold the work log into one line per request and let the chat be resized ([#61](https://github.com/PartBuddy/partbuddy/issues/61)) ([3d2fa6d](https://github.com/PartBuddy/partbuddy/commit/3d2fa6d7bf429ed5582f5e01b0b02b5f4245a681))
* **desktop:** follow every AI step live in the 3D view ([#22](https://github.com/PartBuddy/partbuddy/issues/22)) ([2dfa70f](https://github.com/PartBuddy/partbuddy/commit/2dfa70ffe91004fbb67f4fce400239a921bf181c))
* **desktop:** function blocks for tapped holes, screw holes, insert seats and bosses (F1) ([#100](https://github.com/PartBuddy/partbuddy/issues/100)) ([9ecbea4](https://github.com/PartBuddy/partbuddy/commit/9ecbea4df38ab6204a025fa41580c269165fe5c5))
* **desktop:** give the 3D view depth with sky light and a shadow under the part ([#58](https://github.com/PartBuddy/partbuddy/issues/58)) ([0afe00d](https://github.com/PartBuddy/partbuddy/commit/0afe00d40e3fd704311b4b20c337c285f1d74696))
* **desktop:** icons from Zoo Design Studio for CAD operations, common CAD terms ([#53](https://github.com/PartBuddy/partbuddy/issues/53)) ([fbe950b](https://github.com/PartBuddy/partbuddy/commit/fbe950bfed000d6211aa4827227218f3e63f94d9))
* **desktop:** import STEP, IGES and meshes as a project or into the open one (B4) ([#92](https://github.com/PartBuddy/partbuddy/issues/92)) ([7b62441](https://github.com/PartBuddy/partbuddy/commit/7b62441d38bdedcf59e4a6956768383a8bca1695))
* **desktop:** installer for Windows with an update check through GitHub releases (B10) ([#99](https://github.com/PartBuddy/partbuddy/issues/99)) ([b4213c9](https://github.com/PartBuddy/partbuddy/commit/b4213c96b8df120047f3316bb18fca8792fd95a2))
* **desktop:** integrate the title bar with the system window buttons ([#29](https://github.com/PartBuddy/partbuddy/issues/29)) ([cd867bd](https://github.com/PartBuddy/partbuddy/commit/cd867bda147a74c890bf6a23f58f6b02b7484ad1))
* **desktop:** interface size, start behaviour, update check switch and a shortcut overview ([#181](https://github.com/PartBuddy/partbuddy/issues/181)) ([e8ea41e](https://github.com/PartBuddy/partbuddy/commit/e8ea41e7fee40313a9df7b0c8933a300de3d8b85))
* **desktop:** keep dimension labels apart and hide them behind the part ([#60](https://github.com/PartBuddy/partbuddy/issues/60)) ([79fa91e](https://github.com/PartBuddy/partbuddy/commit/79fa91ed3efe090e09252e95fbb58adb623f160e))
* **desktop:** keep sketches in the project and draw over a photo (F10) ([#135](https://github.com/PartBuddy/partbuddy/issues/135)) ([6a21009](https://github.com/PartBuddy/partbuddy/commit/6a2100962b4c72478ef9b8446f5cf4059f2762f4))
* **desktop:** keep the conversation with the design ([#72](https://github.com/PartBuddy/partbuddy/issues/72)) ([3dbff16](https://github.com/PartBuddy/partbuddy/commit/3dbff16ada262e9cc8798876abfb0230e1747a03))
* **desktop:** link the ChatGPT plan's usage page at the chip ([#131](https://github.com/PartBuddy/partbuddy/issues/131)) ([05b0d57](https://github.com/PartBuddy/partbuddy/commit/05b0d5722ff2d21b2117ee3a8c8973d0eb3e2c06))
* **desktop:** local models through Ollama as an assistant route (F8) ([#113](https://github.com/PartBuddy/partbuddy/issues/113)) ([bd54bc1](https://github.com/PartBuddy/partbuddy/commit/bd54bc1e752a03c90966c75fa9fc16c4e5c9769f))
* **desktop:** logo block from an SVG file (F1) ([#103](https://github.com/PartBuddy/partbuddy/issues/103)) ([49a71f6](https://github.com/PartBuddy/partbuddy/commit/49a71f6e88ac1e546fda9513b43fa39640ec8650))
* **desktop:** measure a material's tolerances with three test pieces ([#185](https://github.com/PartBuddy/partbuddy/issues/185)) ([c20e04c](https://github.com/PartBuddy/partbuddy/commit/c20e04cb2c003cd9129f04c54886dc0768175549))
* **desktop:** name a new part after its body, show its save state, quieter status bar ([#50](https://github.com/PartBuddy/partbuddy/issues/50)) ([5d6a288](https://github.com/PartBuddy/partbuddy/commit/5d6a288974f10a1619fbb2ca41cb047957d11ba1))
* **desktop:** notes on the model, kept in the design file (M2b-1) ([#40](https://github.com/PartBuddy/partbuddy/issues/40)) ([cca3ae7](https://github.com/PartBuddy/partbuddy/commit/cca3ae73010794a0e1bba80e1f717a8954d6ad5d))
* **desktop:** one button family with every state, tooltips on icon buttons ([#172](https://github.com/PartBuddy/partbuddy/issues/172)) ([741e35b](https://github.com/PartBuddy/partbuddy/commit/741e35b6bf63e4cc7ace4f542600bc5c624196a4))
* **desktop:** one dialog frame with close button, tone badges, still busy bar under reduced motion ([#176](https://github.com/PartBuddy/partbuddy/issues/176)) ([a73b722](https://github.com/PartBuddy/partbuddy/commit/a73b7229c733858db4a063efd8ffeede22cf7c95))
* **desktop:** one menu and popover look with motion, sections and separators ([#175](https://github.com/PartBuddy/partbuddy/issues/175)) ([a334dec](https://github.com/PartBuddy/partbuddy/commit/a334dec1096f9514b4740183491901d25daefcff))
* **desktop:** one settings schema and file, old profiles migrated, reset per section ([#180](https://github.com/PartBuddy/partbuddy/issues/180)) ([731d052](https://github.com/PartBuddy/partbuddy/commit/731d05257cda904f256b614e505154920e7cb4cb))
* **desktop:** open the design in the slicer and print on a chosen face (B8) ([#97](https://github.com/PartBuddy/partbuddy/issues/97)) ([e211e9b](https://github.com/PartBuddy/partbuddy/commit/e211e9b726baeb84b9f8828c78299db0cb83fd40))
* **desktop:** own recycle bin with restore on the start page ([#159](https://github.com/PartBuddy/partbuddy/issues/159)) ([c3874c3](https://github.com/PartBuddy/partbuddy/commit/c3874c32e8dfd6a7d191c51a47b112e2927f626e))
* **desktop:** parameter panel with preview, slider and range hints ([#56](https://github.com/PartBuddy/partbuddy/issues/56)) ([828c5be](https://github.com/PartBuddy/partbuddy/commit/828c5bee21c03517074ee89af1f344351ccd4538))
* **desktop:** parts list with copies, print state and filament in the structure tree ([#163](https://github.com/PartBuddy/partbuddy/issues/163)) ([3eaf1ba](https://github.com/PartBuddy/partbuddy/commit/3eaf1bac7c5290ed60a95fe39fdcf4b5f15c9a89))
* **desktop:** paste and drop pictures into the chat ([#112](https://github.com/PartBuddy/partbuddy/issues/112)) ([bfdb02c](https://github.com/PartBuddy/partbuddy/commit/bfdb02c4c18c5188aac0317d052ad777a5234bb1))
* **desktop:** photo import for the assistant (F6) ([#110](https://github.com/PartBuddy/partbuddy/issues/110)) ([af5fea7](https://github.com/PartBuddy/partbuddy/commit/af5fea7de8b0170690de0222a1e9b5cfe800924d))
* **desktop:** pick edges and vertices, studio light and standard views (M1a) ([#33](https://github.com/PartBuddy/partbuddy/issues/33)) ([ca28684](https://github.com/PartBuddy/partbuddy/commit/ca2868468cb632644362cc7dbbf437e0afadb99c))
* **desktop:** printer and material profiles for ready-to-print (M7) ([#73](https://github.com/PartBuddy/partbuddy/issues/73)) ([7010629](https://github.com/PartBuddy/partbuddy/commit/7010629005ef9472e34c187674b7b6d27c2f0dde))
* **desktop:** projects as folders with new, open, rename, duplicate and trash (B2) ([#89](https://github.com/PartBuddy/partbuddy/issues/89)) ([4366f3b](https://github.com/PartBuddy/partbuddy/commit/4366f3b2d9043980055b118750dc8a67b14dc542))
* **desktop:** questions and plans as cards in the chat (M2a-2) ([#38](https://github.com/PartBuddy/partbuddy/issues/38)) ([ca7e4a4](https://github.com/PartBuddy/partbuddy/commit/ca7e4a422744f004c59db211d600f278af46c776))
* **desktop:** ready-to-print light with findings on the model (M7) ([#74](https://github.com/PartBuddy/partbuddy/issues/74)) ([d6b52a0](https://github.com/PartBuddy/partbuddy/commit/d6b52a0f6a65271308762c46a9fed8acc2f0c1c9))
* **desktop:** recommend SolidCraft 0.40.0-rc.3 ([#191](https://github.com/PartBuddy/partbuddy/issues/191)) ([f072161](https://github.com/PartBuddy/partbuddy/commit/f0721611e2487b9d763735939173caa1469d852e))
* **desktop:** render assistant answers as Markdown ([#23](https://github.com/PartBuddy/partbuddy/issues/23)) ([fb57b48](https://github.com/PartBuddy/partbuddy/commit/fb57b487096d6e244fc9105fc304db91c06ebf78))
* **desktop:** rough sketch for the assistant (F4) ([#106](https://github.com/PartBuddy/partbuddy/issues/106)) ([feed31c](https://github.com/PartBuddy/partbuddy/commit/feed31c5f821d262435c380cc6d16baae4f51f2d))
* **desktop:** run SolidCraft without a window and keep the design between runs ([#30](https://github.com/PartBuddy/partbuddy/issues/30)) ([50c582e](https://github.com/PartBuddy/partbuddy/commit/50c582e4e597acbcd21e275a406ed9bef3b9c5e4))
* **desktop:** seat standard parts from SolidCraft's library in a hole (B7) ([#96](https://github.com/PartBuddy/partbuddy/issues/96)) ([9e8328b](https://github.com/PartBuddy/partbuddy/commit/9e8328bb731f0ae463f66cab0550dbafc8348084))
* **desktop:** settings window with general, SolidCraft, assistant, printer and about (B6) ([#94](https://github.com/PartBuddy/partbuddy/issues/94)) ([4b9c9d5](https://github.com/PartBuddy/partbuddy/commit/4b9c9d54a35080adeffd14916090a44b6cb7a222))
* **desktop:** settings with search, groups, deep links and full keyboard use ([#178](https://github.com/PartBuddy/partbuddy/issues/178)) ([588fcbb](https://github.com/PartBuddy/partbuddy/commit/588fcbbc457c710d7fed49ea4a53a4968d698d42))
* **desktop:** sharing package for Printables and MakerWorld (F5) ([#107](https://github.com/PartBuddy/partbuddy/issues/107)) ([e145cbb](https://github.com/PartBuddy/partbuddy/commit/e145cbb5a2cf8167c8112465eec246a2966f34c4))
* **desktop:** sharing package lists the standard parts to buy ([#150](https://github.com/PartBuddy/partbuddy/issues/150)) ([ebe9093](https://github.com/PartBuddy/partbuddy/commit/ebe909324028ca6701d129b80fe1417c39f3ab3f))
* **desktop:** show how full the conversation's context window is ([#132](https://github.com/PartBuddy/partbuddy/issues/132)) ([26db3bb](https://github.com/PartBuddy/partbuddy/commit/26db3bbb717a7091f4a659593074d213488d91c5))
* **desktop:** show sketches and other non-body steps live in the 3D view ([#25](https://github.com/PartBuddy/partbuddy/issues/25)) ([2a61644](https://github.com/PartBuddy/partbuddy/commit/2a61644f7e5c45d0b11644a4f0c91ef5f983181a))
* **desktop:** show the Claude plan's five-hour and weekly usage ([#130](https://github.com/PartBuddy/partbuddy/issues/130)) ([73b87d5](https://github.com/PartBuddy/partbuddy/commit/73b87d572b02a953d390b744d9f01d6ed161c9db))
* **desktop:** show what the assistant builds in the view ([#57](https://github.com/PartBuddy/partbuddy/issues/57)) ([46505b0](https://github.com/PartBuddy/partbuddy/commit/46505b07c6dfac02beb37b19098e67c544ecf8e1))
* **desktop:** sketch sheets for front, top and side, and a scale per square (F10) ([#134](https://github.com/PartBuddy/partbuddy/issues/134)) ([334eccb](https://github.com/PartBuddy/partbuddy/commit/334eccb42042d149cb25902b5fd19611c7fa6abc))
* **desktop:** sketch with shapes, dimensions and labels (F9) ([#133](https://github.com/PartBuddy/partbuddy/issues/133)) ([16e410c](https://github.com/PartBuddy/partbuddy/commit/16e410c5386684d687af60391e5413101f3153b2))
* **desktop:** snap fit block with its strain in the form (F1) ([#102](https://github.com/PartBuddy/partbuddy/issues/102)) ([cf0dd05](https://github.com/PartBuddy/partbuddy/commit/cf0dd053b502b3843c6d9f7329b423ce783c5797))
* **desktop:** start on the start page by default and open no project on its own (B3) ([#91](https://github.com/PartBuddy/partbuddy/issues/91)) ([dd0ed37](https://github.com/PartBuddy/partbuddy/commit/dd0ed37d06e95644972a492c3f24edee5b3a51ea))
* **desktop:** start page sorts projects and acts on every tile ([#158](https://github.com/PartBuddy/partbuddy/issues/158)) ([4cbe773](https://github.com/PartBuddy/partbuddy/commit/4cbe773f4c767e417620853177bf6766fe09da9e))
* **desktop:** start page with project tiles, search, new, open and import (B3) ([#90](https://github.com/PartBuddy/partbuddy/issues/90)) ([8ca86f5](https://github.com/PartBuddy/partbuddy/commit/8ca86f5d937384ece21b7a0e950597e26cff2576))
* **desktop:** stop an assistant that repeats the same tool calls ([#117](https://github.com/PartBuddy/partbuddy/issues/117)) ([e0091b9](https://github.com/PartBuddy/partbuddy/commit/e0091b93eb10496c5cfa563e47e08974c5b2d1de))
* **desktop:** structure tree and timeline (M1c) ([#36](https://github.com/PartBuddy/partbuddy/issues/36)) ([b8b4fe4](https://github.com/PartBuddy/partbuddy/commit/b8b4fe49d06f7a6390906b9f455b9677a732c167))
* **desktop:** structure tree as a CAD browser with parameter table ([#166](https://github.com/PartBuddy/partbuddy/issues/166)) ([c5015c7](https://github.com/PartBuddy/partbuddy/commit/c5015c740b69f217139dcca56dc081cd0941d290))
* **desktop:** tabs and list rows with every state, links with focus rings ([#177](https://github.com/PartBuddy/partbuddy/issues/177)) ([ee1a9df](https://github.com/PartBuddy/partbuddy/commit/ee1a9df99a1b6bc30f594f056c1e2c1c69fdfbd8))
* **desktop:** take donations through Ko-fi ([#121](https://github.com/PartBuddy/partbuddy/issues/121)) ([98103f7](https://github.com/PartBuddy/partbuddy/commit/98103f7305cba0e6f3357efce246d1f1ed97219a))
* **desktop:** tell the assistant what the user selected and sees in the view ([#28](https://github.com/PartBuddy/partbuddy/issues/28)) ([7a213d5](https://github.com/PartBuddy/partbuddy/commit/7a213d5d4f0adc520a5426ab3c1bf1dd15e35520))
* **desktop:** templates to start a project from (F3) ([#105](https://github.com/PartBuddy/partbuddy/issues/105)) ([5f8b5ae](https://github.com/PartBuddy/partbuddy/commit/5f8b5ae06ef615b6115779746599d22d70fa62a7))
* **desktop:** text fields with every state, units inside the frame, errors tied to their field ([#173](https://github.com/PartBuddy/partbuddy/issues/173)) ([b178159](https://github.com/PartBuddy/partbuddy/commit/b1781593eed204c91edfaf9050e27fdf390a6662))
* **desktop:** text, nut trap, slot and lip blocks (F1) ([#101](https://github.com/PartBuddy/partbuddy/issues/101)) ([9f39e92](https://github.com/PartBuddy/partbuddy/commit/9f39e928410520003d888b462443e05c5f78d8c3))
* **desktop:** the assistant researches on the web with sources as cards (B7) ([#95](https://github.com/PartBuddy/partbuddy/issues/95)) ([e254efe](https://github.com/PartBuddy/partbuddy/commit/e254efe45e073fe733ff4f743ac0ac5e0c207860))
* **desktop:** tool notes for the assistant and a tighter tool policy (M2a-3) ([#39](https://github.com/PartBuddy/partbuddy/issues/39)) ([73c82e6](https://github.com/PartBuddy/partbuddy/commit/73c82e6f2f4d381a65f645e9d4b80a68fef5310b))
* **desktop:** undo, export and open in SolidCraft without the window ([#31](https://github.com/PartBuddy/partbuddy/issues/31)) ([31cf98b](https://github.com/PartBuddy/partbuddy/commit/31cf98b2d7995b82e3ea54e5084978f2bdda269f))
* **desktop:** use the ChatGPT plan through Sign in with ChatGPT ([#20](https://github.com/PartBuddy/partbuddy/issues/20)) ([cf371b1](https://github.com/PartBuddy/partbuddy/commit/cf371b16a8b46e6649321597b360bec7636c56cf))
* **desktop:** use the Claude subscription by default, API billing only on purpose ([#24](https://github.com/PartBuddy/partbuddy/issues/24)) ([af45a2f](https://github.com/PartBuddy/partbuddy/commit/af45a2f1fcd7fbea6c06869e8fb8c0fc6b0f3d2e))
* **desktop:** use the normal face for names and numbers instead of monospace ([#64](https://github.com/PartBuddy/partbuddy/issues/64)) ([4468146](https://github.com/PartBuddy/partbuddy/commit/4468146345971b7aafeae9bb7574e939c16c64e3))
* **desktop:** use the user's Claude subscription through Claude Code and a gate proxy ([#19](https://github.com/PartBuddy/partbuddy/issues/19)) ([b445c7f](https://github.com/PartBuddy/partbuddy/commit/b445c7fe72aa55f1028dc8c751e014a149cce34c))
* **desktop:** versions become milestones and open as projects of their own ([#161](https://github.com/PartBuddy/partbuddy/issues/161)) ([0e3969e](https://github.com/PartBuddy/partbuddy/commit/0e3969ee95cee525187672679cf48ee41655e10d))
* **desktop:** versions with names, before requests and at exports, compare and restore (B5) ([#93](https://github.com/PartBuddy/partbuddy/issues/93)) ([6eccf65](https://github.com/PartBuddy/partbuddy/commit/6eccf65ec508527dfc5e264902590996aa28a8c8))
* **desktop:** work log with step cards and going back to a state (M2a-1) ([#37](https://github.com/PartBuddy/partbuddy/issues/37)) ([12685fc](https://github.com/PartBuddy/partbuddy/commit/12685fc456c2c6c7c7b35dcb90ce806370052b86))
* **desktop:** write a log file and show it from the settings ([#136](https://github.com/PartBuddy/partbuddy/issues/136)) ([047cd91](https://github.com/PartBuddy/partbuddy/commit/047cd9164e1ef1e3544ef60134d7be8889672dde))

### Bug Fixes

* **desktop:** a click to select no longer takes the camera from the framing ([#49](https://github.com/PartBuddy/partbuddy/issues/49)) ([af4bfe0](https://github.com/PartBuddy/partbuddy/commit/af4bfe0f742fbfca222249dfd70cbf5aed1410e9))
* **desktop:** a printer change keeps snapped sizes on the new grid ([#170](https://github.com/PartBuddy/partbuddy/issues/170)) ([a6cb649](https://github.com/PartBuddy/partbuddy/commit/a6cb6498e5e12b59d689046a738e43402898ff37))
* **desktop:** a token refresh of another Claude Code process is no sign-out ([#187](https://github.com/PartBuddy/partbuddy/issues/187)) ([e446086](https://github.com/PartBuddy/partbuddy/commit/e44608643a0e508af28e25050528f2cc54141135))
* **desktop:** assistant reads the print check, names new parts, keeps value sources true ([#147](https://github.com/PartBuddy/partbuddy/issues/147)) ([1457855](https://github.com/PartBuddy/partbuddy/commit/14578553878f855f3173fd934e0524f46798d30c))
* **desktop:** chat open points – expired sign-in, accessibility, long chats, third-party notices ([#153](https://github.com/PartBuddy/partbuddy/issues/153)) ([966ebbb](https://github.com/PartBuddy/partbuddy/commit/966ebbb7ee6709c970449b3a0a31b09ce327737a))
* **desktop:** chat polish – answers, failures, examples, attachments, German chip ([#142](https://github.com/PartBuddy/partbuddy/issues/142)) ([d8e7cec](https://github.com/PartBuddy/partbuddy/commit/d8e7cec6c364e78bcf7663b8d9804a65d774b0e7))
* **desktop:** draw the floor shadow under the part again ([#118](https://github.com/PartBuddy/partbuddy/issues/118)) ([6adaa4d](https://github.com/PartBuddy/partbuddy/commit/6adaa4dba2b24b04c4e5ddfb9912d0ea98730e77))
* **desktop:** effort always shows the level that really runs ([#114](https://github.com/PartBuddy/partbuddy/issues/114)) ([a301427](https://github.com/PartBuddy/partbuddy/commit/a301427752365791ca85fb28ba64a1aa68cf4b35))
* **desktop:** fit the sketch into a low window so its buttons stay in reach ([#141](https://github.com/PartBuddy/partbuddy/issues/141)) ([49eb1d0](https://github.com/PartBuddy/partbuddy/commit/49eb1d0fe5fcd79d4448ea3a7b4f70b5f10723ba))
* **desktop:** hand SolidCraft long paths, never 8.3 short names ([#169](https://github.com/PartBuddy/partbuddy/issues/169)) ([19d38e0](https://github.com/PartBuddy/partbuddy/commit/19d38e0fd0656a1d3e74bba55176675cf8739c84))
* **desktop:** keep a growing design framed until the user moves the camera ([#47](https://github.com/PartBuddy/partbuddy/issues/47)) ([e80e191](https://github.com/PartBuddy/partbuddy/commit/e80e191bc2fa70a1340dbf4e7809eca706807bbc))
* **desktop:** keep the assistant's paragraphs apart and ask for usable answers ([#125](https://github.com/PartBuddy/partbuddy/issues/125)) ([79e59d1](https://github.com/PartBuddy/partbuddy/commit/79e59d16e9128c79d789d18d33816a2a7803f233))
* **desktop:** know standard parts the assistant inserted itself ([#188](https://github.com/PartBuddy/partbuddy/issues/188)) ([53396f7](https://github.com/PartBuddy/partbuddy/commit/53396f718e6664342029e420552186a29f3d7126))
* **desktop:** let Stop take Send's place so the model chip keeps its name ([#140](https://github.com/PartBuddy/partbuddy/issues/140)) ([3ab4e8c](https://github.com/PartBuddy/partbuddy/commit/3ab4e8ccb0f3a0448ed20fc8cfe7b89e03b99712))
* **desktop:** let the rollback bar follow the pointer while dragging ([#70](https://github.com/PartBuddy/partbuddy/issues/70)) ([5b8316f](https://github.com/PartBuddy/partbuddy/commit/5b8316f1b89b7697a3f50bf54f4c29eec740720e))
* **desktop:** name the starting printer in the interface language ([#146](https://github.com/PartBuddy/partbuddy/issues/146)) ([2601307](https://github.com/PartBuddy/partbuddy/commit/2601307808e67097fda2fac3c9a8601fcf2f2785))
* **desktop:** place the rollback bar from the step count, not by measuring ([#71](https://github.com/PartBuddy/partbuddy/issues/71)) ([1711b3b](https://github.com/PartBuddy/partbuddy/commit/1711b3b67fee0ca6c9fe816b2d2068daea0d8a47))
* **desktop:** plate bed labels and framing survive a plate opened while the view mounts ([#165](https://github.com/PartBuddy/partbuddy/issues/165)) ([3335456](https://github.com/PartBuddy/partbuddy/commit/3335456a67c4499847a88c453c65dfcb6b756ce9))
* **desktop:** short selection line in the chat and a visible CAD grid ([#69](https://github.com/PartBuddy/partbuddy/issues/69)) ([0474bd3](https://github.com/PartBuddy/partbuddy/commit/0474bd355ea985aa53b212ff8d7d6f224dab55f5))
* **desktop:** show a signed-out Claude Code as signed out ([#129](https://github.com/PartBuddy/partbuddy/issues/129)) ([10e6c6b](https://github.com/PartBuddy/partbuddy/commit/10e6c6b65576880aa1aa40626ddcd797f3537668))
* **desktop:** start Claude Code on its default model with medium effort ([#127](https://github.com/PartBuddy/partbuddy/issues/127)) ([a5af899](https://github.com/PartBuddy/partbuddy/commit/a5af899b231ac20d15458a07bbaa8cceacece49a))
* **desktop:** start page polish – project pictures, calm first start, German template bodies ([#145](https://github.com/PartBuddy/partbuddy/issues/145)) ([4539a95](https://github.com/PartBuddy/partbuddy/commit/4539a95958615fdc44173334f6c7592031ea763c))
* **desktop:** tools polish – notes under dialogs, readable note places, sketch room, expired sign-in ([#149](https://github.com/PartBuddy/partbuddy/issues/149)) ([6250b1e](https://github.com/PartBuddy/partbuddy/commit/6250b1ebb235e6bd27fa48cd13c54d4c87c6b3ac))
* **desktop:** view polish – readable names, compact selection panel, German templates, section labels ([#144](https://github.com/PartBuddy/partbuddy/issues/144)) ([4284083](https://github.com/PartBuddy/partbuddy/commit/42840830398b4a9ab756187f95ecb1b138283b0b))
* **desktop:** viewport feedback – thinner lines zoomed out, brief change glow, iTwin view cube ([#156](https://github.com/PartBuddy/partbuddy/issues/156)) ([e1a9375](https://github.com/PartBuddy/partbuddy/commit/e1a937539eee74c55cde7ef1d03075666cce556d))
* **geometry:** stop flagging threads and snap fits on the ready-to-print light ([#186](https://github.com/PartBuddy/partbuddy/issues/186)) ([4c3f912](https://github.com/PartBuddy/partbuddy/commit/4c3f912195da6eaaeb7e02e86d65c16afe27b516))

### Performance

* **desktop:** code highlighting brings ten grammars instead of all of Shiki ([#152](https://github.com/PartBuddy/partbuddy/issues/152)) ([11f465f](https://github.com/PartBuddy/partbuddy/commit/11f465fcdad9cfd4498c573dda3dd11760017865))

## Changelog

All notable changes are recorded here by release-please from Conventional Commits.
Versioning follows [Semantic Versioning](https://semver.org/).
