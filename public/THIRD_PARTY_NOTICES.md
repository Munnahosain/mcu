# Third-party notices

## BiRefNet Lite ONNX model

The optional offline background-removal engine downloads `onnx-community/BiRefNet_lite-ONNX` from Hugging Face at revision `de15b22ba131738a16dff04aab8bdf8dc32e3ac1`. Its model card identifies the model as MIT licensed. The BiRefNet author has also stated that the released code and weights are MIT licensed and has said users may use the weights commercially under that license.

Sources: [model card](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX), [author's license clarification](https://github.com/ZhengPeng7/BiRefNet/issues/331), [upstream license](https://github.com/ZhengPeng7/BiRefNet/blob/main/LICENSE).

Copyright (c) 2024 ZhengPeng

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Training-data licensing note

The upstream BiRefNet project lists DIS5K among its training datasets. The published [DIS5K terms](https://huggingface.co/datasets/nobg/DIS5K/blob/main/DIS5K%20Dataset%20Terms%20of%20Use.pdf) restrict commercial use of the dataset without permission. That is separate from the model card's MIT declaration, and the model author has stated their view that the released weights are usable under MIT. This project does not redistribute DIS5K data. Because this is a commercial product, obtain your own legal review or written clarification from the relevant rights holders before making the offline model a core commercial promise.

## IS-Net general-use ONNX model (CPU engine)

Devices whose GPU cannot run BiRefNet use `SacredNoir/isnet-general-use-onnx` (`isnet-general-use-q8.onnx`, about 45 MB), a third-party Hugging Face mirror of the IS-Net general-use model. Its model card lists the Apache-2.0 license, the same as the upstream [xuebinqin/DIS](https://github.com/xuebinqin/DIS) project. IS-Net was also trained on DIS5K, so the training-data note above applies here too. The mirror is not pinned to a commit and is not official: before relying on it commercially, copy the file to storage you control (change `CPU_BG_MODEL_ID` in `src/lib/offline-background-remover.ts`) and obtain your own legal review.

## Transformers.js

The local inference runtime is `@huggingface/transformers`, licensed under Apache License 2.0. The license is available at <https://github.com/huggingface/transformers.js/blob/main/LICENSE>.
